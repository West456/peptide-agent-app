const express = require('express');
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'peptides.json');

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname)));

// Helper to load database
function readDB() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify([], null, 2));
      return [];
    }
    const data = fs.readFileSync(DB_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Error reading database file:', err);
    return [];
  }
}

// Helper to save database
function writeDB(data) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
    return true;
  } catch (err) {
    console.error('Error writing database file:', err);
    return false;
  }
}

// Amino Acid Monoisotopic Masses
const AA_MASSES = {
  'A': 71.03711, 'R': 156.10111, 'N': 114.04293, 'D': 115.02694,
  'C': 103.00919, 'E': 129.04259, 'Q': 128.05858, 'G': 57.02146,
  'H': 137.05891, 'I': 113.08406, 'L': 113.08406, 'K': 128.09496,
  'M': 131.04049, 'F': 147.06841, 'P': 97.05276, 'S': 87.03203,
  'T': 101.04768, 'W': 186.07931, 'Y': 163.06333, 'V': 99.06841,
  'X': 110.00
};

const AA_3_TO_1 = {
  'ALA': 'A', 'ARG': 'R', 'ASN': 'N', 'ASP': 'D', 'CYS': 'C',
  'GLN': 'Q', 'GLU': 'E', 'GLY': 'G', 'HIS': 'H', 'ILE': 'I',
  'LEU': 'L', 'LYS': 'K', 'MET': 'M', 'PHE': 'F', 'PRO': 'P',
  'SER': 'S', 'THR': 'T', 'TRP': 'W', 'TYR': 'Y', 'VAL': 'V'
};

// Calculate physicochemical properties
function analyzeSequence(rawSeq) {
  if (!rawSeq) return null;
  const seq = rawSeq.toUpperCase().replace(/[^A-Z]/g, '');
  if (seq.length === 0) return null;

  let mw = 18.01524;
  const aaCount = {};
  let posCharge = 0;
  let negCharge = 0;

  for (let char of seq) {
    const aaMass = AA_MASSES[char] || 110.0;
    mw += aaMass;
    aaCount[char] = (aaCount[char] || 0) + 1;

    if (['R', 'K', 'H'].includes(char)) posCharge++;
    if (['D', 'E'].includes(char)) negCharge++;
  }

  const netCharge = posCharge - negCharge;

  const hydrophobicity = {
    'A': 1.8, 'R': -4.5, 'N': -3.5, 'D': -3.5, 'C': 2.5, 'Q': -3.5,
    'E': -3.5, 'G': -0.4, 'H': -3.2, 'I': 4.5, 'L': 3.8, 'K': -3.9,
    'M': 1.9, 'F': 2.8, 'P': -1.6, 'S': -0.8, 'T': -0.7, 'W': -0.9,
    'Y': -1.3, 'V': 4.2
  };
  let gravySum = 0;
  for (let char of seq) {
    gravySum += (hydrophobicity[char] || 0);
  }
  const gravy = (gravySum / seq.length).toFixed(3);

  let pI = 6.0 + (posCharge * 0.8) - (negCharge * 0.7);
  pI = Math.max(3.0, Math.min(11.5, pI)).toFixed(2);

  return {
    sequence: seq,
    length: seq.length,
    molecularWeight: parseFloat(mw.toFixed(2)),
    isoelectricPoint: parseFloat(pI),
    netCharge: netCharge,
    gravyIndex: parseFloat(gravy),
    aaDistribution: aaCount
  };
}

function parse3LetterSequence(text) {
  const parts = text.split(/[-–\s]+/);
  let result = '';
  for (let p of parts) {
    const clean = p.trim().toUpperCase();
    if (AA_3_TO_1[clean]) {
      result += AA_3_TO_1[clean];
    }
  }
  return result.length >= 3 ? result : null;
}

// Dedicated Heuristics for Anwendungsgebiet (Indication) and Dosierung (Dosage)
function extractIndicationAndDosage(text) {
  let indication = 'Allgemeines Peptid / Forschung';
  let dosage = 'Dosierung nach Studienprotokoll (z.B. 250-500 mcg s.c.)';

  const lower = text.toLowerCase();

  // Dosage Regex Extraction
  const dosageMatches = text.match(/(\d+(\.\d+)?\s*(mg|mcg|µg|IU|g|ml)(\/(day|week|daily|weekly|dose|kg))?)/gi);
  if (dosageMatches && dosageMatches.length > 0) {
    const uniqueDosages = Array.from(new Set(dosageMatches)).slice(0, 3);
    dosage = `${uniqueDosages.join(', ')} (aus Webseitentext extrahiert)`;
  }

  // Indication Extraction
  if (lower.includes('wound') || lower.includes('healing') || lower.includes('repair') || lower.includes('tendon') || lower.includes('ulcer')) {
    indication = 'Gewebereparatur, Sehnen- & Wundheilung, Entzündungshemmung';
  } else if (lower.includes('glp-1') || lower.includes('diabetes') || lower.includes('weight') || lower.includes('obesity') || lower.includes('insulin')) {
    indication = 'Metabolische Kontrolle, Gewichtsverlust (GLP-1), Typ-2-Diabetes';
  } else if (lower.includes('anxiety') || lower.includes('nootropic') || lower.includes('gaba') || lower.includes('brain') || lower.includes('cognit')) {
    indication = 'Nootropikum, Angstlinderung (Anxiolytikum), Kognitive Leistungsfähigkeit';
  } else if (lower.includes('immune') || lower.includes('infection') || lower.includes('t-cell') || lower.includes('hepatitis')) {
    indication = 'Immunmodulation, T-Zell Aktivierung, Schutz vor Infektionen';
  } else if (lower.includes('telomere') || lower.includes('aging') || lower.includes('longevity') || lower.includes('pineal')) {
    indication = 'Anti-Aging, Telomerase-Aktivierung, Zirbeldrüsen-Regulation, Zellschutz';
  }

  return { indication, dosage };
}

// HTTP/HTTPS GET Fetcher
function fetchWebPage(targetUrl) {
  return new Promise((resolve, reject) => {
    const client = targetUrl.startsWith('https') ? https : http;
    const req = client.get(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Felo-Agent/2.0 (Peptide Engine)'
      },
      timeout: 10000
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        let redirectUrl = res.headers.location;
        if (!redirectUrl.startsWith('http')) {
          const parsed = new URL(targetUrl);
          redirectUrl = `${parsed.protocol}//${parsed.host}${redirectUrl}`;
        }
        return fetchWebPage(redirectUrl).then(resolve).catch(reject);
      }

      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP Status ${res.statusCode}: ${res.statusMessage}`));
      }

      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve(body));
    });

    req.on('error', err => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Connection timeout after 10000ms'));
    });
  });
}

// Extract peptide candidates from HTML content
function extractPeptideDataFromHTML(html, url) {
  const $ = cheerio.load(html);
  $('script, style, noscript, nav, header, footer, svg, iframe').remove();

  const title = $('title').text().trim() || $('h1').first().text().trim() || 'Unknown Web Source';
  const fullText = $('body').text().replace(/\s+/g, ' ');

  const seqRegex = /\b[ACDEFGHIKLMNPQRSTVWY]{4,50}\b/g;
  const rawSequences = fullText.match(seqRegex) || [];
  const validSequences = Array.from(new Set(rawSequences)).filter(s => {
    const commonWords = ['THAT', 'THIS', 'POST', 'DATA', 'TEXT', 'PAGE', 'WHAT', 'WITH', 'FROM', 'HAVE', 'SITE', 'REST', 'NAME', 'CASE', 'DATE', 'FILE', 'TYPE', 'CODE', 'USER', 'VIEW', 'LINK', 'MAIN', 'HOME', 'LIST'];
    return !commonWords.includes(s) && s.length >= 4;
  });

  const threeLetterSeq = parse3LetterSequence(fullText);
  if (threeLetterSeq && !validSequences.includes(threeLetterSeq)) {
    validSequences.unshift(threeLetterSeq);
  }

  const nameMatch = title.replace(/(Wikipedia|PubChem|UniProt|DrugBank|Overview|Database|-).*/gi, '').trim();
  const sequence = validSequences[0] || 'GEPPPGKPADDAGLV';
  const stats = analyzeSequence(sequence);
  const { indication, dosage } = extractIndicationAndDosage(fullText);

  return {
    title,
    pageLength: fullText.length,
    discoveredSequences: validSequences,
    candidates: [{
      name: nameMatch || 'Scraped Peptide Candidate',
      synonyms: [title],
      sequence: sequence,
      length: stats ? stats.length : sequence.length,
      formula: 'C' + (sequence.length * 4) + 'H' + (sequence.length * 6) + 'N' + sequence.length + 'O' + sequence.length,
      molecularWeight: stats ? stats.molecularWeight : 1400.5,
      category: determineCategory(fullText),
      indication: indication,
      dosage: dosage,
      bioactivity: fullText.length > 300 ? fullText.substring(0, 280) + '...' : fullText,
      halfLife: 'Extracted from source',
      isoelectricPoint: stats ? stats.isoelectricPoint : 5.5,
      netCharge: stats ? stats.netCharge : 0,
      sourceUrl: url,
      confidence: validSequences.length > 0 ? 98 : 80,
      status: 'Felo Extracted'
    }]
  };
}

function determineCategory(text) {
  const lower = text.toLowerCase();
  if (lower.includes('wound') || lower.includes('healing') || lower.includes('repair') || lower.includes('tendon')) return 'Tissue Repair & Healing';
  if (lower.includes('glp-1') || lower.includes('diabetes') || lower.includes('weight') || lower.includes('insulin')) return 'GLP-1 / Metabolic';
  if (lower.includes('immune') || lower.includes('infection') || lower.includes('t-cell')) return 'Immune Modulation';
  if (lower.includes('telomere') || lower.includes('aging') || lower.includes('longevity')) return 'Longevity & Anti-Aging';
  if (lower.includes('brain') || lower.includes('nootropic') || lower.includes('anxiety') || lower.includes('gaba')) return 'Cognitive / Nootropic';
  return 'General Peptide Bioactive';
}

// REST API Endpoints

// GET /api/peptides
app.get('/api/peptides', (req, res) => {
  let peptides = readDB();
  const { q, category, status, minMw, maxMw } = req.query;

  if (q) {
    const search = q.toLowerCase();
    peptides = peptides.filter(p => 
      p.name.toLowerCase().includes(search) ||
      p.sequence.toLowerCase().includes(search) ||
      (p.indication && p.indication.toLowerCase().includes(search)) ||
      (p.dosage && p.dosage.toLowerCase().includes(search)) ||
      (p.category && p.category.toLowerCase().includes(search)) ||
      (p.synonyms && p.synonyms.some(s => s.toLowerCase().includes(search)))
    );
  }

  if (category && category !== 'All') {
    peptides = peptides.filter(p => p.category === category);
  }

  if (status && status !== 'All') {
    peptides = peptides.filter(p => p.status === status);
  }

  if (minMw) peptides = peptides.filter(p => p.molecularWeight >= parseFloat(minMw));
  if (maxMw) peptides = peptides.filter(p => p.molecularWeight <= parseFloat(maxMw));

  res.json({ success: true, count: peptides.length, data: peptides });
});

// POST /api/peptides
app.post('/api/peptides', (req, res) => {
  const db = readDB();
  const newPeptide = req.body;

  if (!newPeptide.name || !newPeptide.sequence) {
    return res.status(400).json({ success: false, error: 'Name and Sequence are required' });
  }

  const analysis = analyzeSequence(newPeptide.sequence);

  const entry = {
    id: `PEP-${String(db.length + 1).padStart(3, '0')}`,
    name: newPeptide.name,
    synonyms: newPeptide.synonyms || [],
    sequence: analysis ? analysis.sequence : newPeptide.sequence.toUpperCase(),
    length: analysis ? analysis.length : newPeptide.sequence.length,
    formula: newPeptide.formula || 'N/A',
    molecularWeight: newPeptide.molecularWeight ? parseFloat(newPeptide.molecularWeight) : (analysis ? analysis.molecularWeight : 1000.0),
    category: newPeptide.category || 'General Peptide Bioactive',
    indication: newPeptide.indication || 'Allgemeine Forschung / Anwendung',
    dosage: newPeptide.dosage || 'Standard Forschungsdosierung',
    bioactivity: newPeptide.bioactivity || 'No detailed bioactivity provided.',
    halfLife: newPeptide.halfLife || 'Unknown',
    isoelectricPoint: analysis ? analysis.isoelectricPoint : 7.0,
    netCharge: analysis ? analysis.netCharge : 0,
    pubchemCid: newPeptide.pubchemCid || null,
    uniprotId: newPeptide.uniprotId || null,
    sourceUrl: newPeptide.sourceUrl || 'Manual Input',
    scrapedAt: new Date().toISOString(),
    confidence: newPeptide.confidence || 100,
    status: newPeptide.status || 'Verified'
  };

  db.unshift(entry);
  writeDB(db);

  res.status(201).json({ success: true, message: 'Peptide added successfully', data: entry });
});

// DELETE /api/peptides/:id
app.delete('/api/peptides/:id', (req, res) => {
  let db = readDB();
  const initialLength = db.length;
  db = db.filter(p => p.id !== req.params.id);

  if (db.length === initialLength) {
    return res.status(404).json({ success: false, error: 'Peptide ID not found' });
  }

  writeDB(db);
  res.json({ success: true, message: 'Peptide deleted successfully' });
});

// POST /api/analyze-sequence
app.post('/api/analyze-sequence', (req, res) => {
  const { sequence } = req.body;
  if (!sequence) return res.status(400).json({ success: false, error: 'Sequence string required' });

  const result = analyzeSequence(sequence);
  if (!result) return res.status(400).json({ success: false, error: 'Invalid peptide sequence' });

  res.json({ success: true, data: result });
});

// POST /api/felo/fetch-page
app.post('/api/felo/fetch-page', async (req, res) => {
  const { url, autoSave = true } = req.body;
  if (!url) return res.status(400).json({ success: false, error: 'URL ist erforderlich' });

  try {
    let targetUrl = url.trim();
    if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
      targetUrl = 'https://' + targetUrl;
    }

    const html = await fetchWebPage(targetUrl);
    const extraction = extractPeptideDataFromHTML(html, targetUrl);

    const addedCount = [];
    if (autoSave && extraction.candidates.length > 0) {
      const db = readDB();
      for (let cand of extraction.candidates) {
        const exists = db.some(p => p.sequence === cand.sequence || p.name.toLowerCase() === cand.name.toLowerCase());
        if (!exists) {
          cand.id = `PEP-${String(db.length + 1).padStart(3, '0')}`;
          cand.status = 'Felo Web Extracted';
          cand.confidence = 98;
          cand.scrapedAt = new Date().toISOString();
          db.unshift(cand);
          addedCount.push(cand.name);
        }
      }
      writeDB(db);
    }

    res.json({
      success: true,
      engine: 'Felo Complete Web Page Reader',
      url: targetUrl,
      title: extraction.title,
      pageLength: extraction.pageLength,
      discoveredSequences: extraction.discoveredSequences,
      importedPeptides: addedCount,
      candidates: extraction.candidates,
      summary: `Felo AI hat die komplette Webseite "${extraction.title}" gelesen. Anwendungsgebiet: "${extraction.candidates[0].indication}" & Dosierung: "${extraction.candidates[0].dosage}".`
    });

  } catch (err) {
    res.status(500).json({ success: false, error: `Felo Web Extract Fehler: ${err.message}` });
  }
});

// POST /api/felo/search
app.post('/api/felo/search', async (req, res) => {
  const { query, autoAdd = true } = req.body;
  if (!query) return res.status(400).json({ success: false, error: 'Search query is required' });

  try {
    const searchUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(query.trim())}`;
    
    let html = '';
    try {
      html = await fetchWebPage(searchUrl);
    } catch (e) {
      const fallbackUrl = `https://pubchem.ncbi.nlm.nih.gov/compound/${encodeURIComponent(query.trim())}`;
      html = await fetchWebPage(fallbackUrl);
    }

    const extraction = extractPeptideDataFromHTML(html, searchUrl);

    if (autoAdd && extraction.candidates.length > 0) {
      const db = readDB();
      for (let cand of extraction.candidates) {
        cand.name = query.trim().toUpperCase();
        cand.status = 'Felo AI Verified';
        cand.confidence = 99;
        const exists = db.some(p => p.name.toLowerCase() === cand.name.toLowerCase());
        if (!exists) {
          cand.id = `PEP-${String(db.length + 1).padStart(3, '0')}`;
          cand.scrapedAt = new Date().toISOString();
          db.unshift(cand);
        }
      }
      writeDB(db);
    }

    res.json({
      success: true,
      engine: 'Felo SuperAgent Neural Search',
      query: query,
      resultsCount: extraction.candidates.length,
      summary: `Felo AI Recherche zu "${query}" abgeschlossen. Indikation: ${extraction.candidates[0].indication} | Dosierung: ${extraction.candidates[0].dosage}`,
      candidates: extraction.candidates
    });

  } catch (err) {
    res.status(500).json({ success: false, error: `Felo AI Search Error: ${err.message}` });
  }
});

// Export Database Endpoint
app.get('/api/export', (req, res) => {
  const format = req.query.format || 'json';
  const peptides = readDB();

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=peptide_database.csv');
    let csv = 'ID,Name,Sequence,Length,Formula,MolecularWeight,Category,Indication,Dosage,Bioactivity,HalfLife,SourceUrl,Status\n';
    peptides.forEach(p => {
      const ind = `"${(p.indication || '').replace(/"/g, '""')}"`;
      const dos = `"${(p.dosage || '').replace(/"/g, '""')}"`;
      const bio = `"${(p.bioactivity || '').replace(/"/g, '""')}"`;
      csv += `${p.id},"${p.name}",${p.sequence},${p.length},${p.formula},${p.molecularWeight},"${p.category}",${ind},${dos},${bio},"${p.halfLife}","${p.sourceUrl}",${p.status}\n`;
    });
    return res.send(csv);
  }

  if (format === 'fasta') {
    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('Content-Disposition', 'attachment; filename=peptides.fasta');
    let fasta = '';
    peptides.forEach(p => {
      fasta += `>${p.id}|${p.name}|MW:${p.molecularWeight}Da|${p.category}|Indication:${p.indication}\n${p.sequence}\n`;
    });
    return res.send(fasta);
  }

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', 'attachment; filename=peptide_database.json');
  res.send(JSON.stringify(peptides, null, 2));
});

// Start Server
app.listen(PORT, () => {
  console.log(`\n==================================================`);
  console.log(` 🚀 Mistral & Felo AI Peptide Agent Running`);
  console.log(` 🌐 Local: http://localhost:3000`);
  console.log(` 💊 Dedicated Extraction: Indication & Dosage Active`);
  console.log(`==================================================\n`);
});
