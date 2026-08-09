// Global State
let peptidesData = [];
let activePeptide = null;

// On Page Load
document.addEventListener('DOMContentLoaded', () => {
  loadPeptides();
});

// Tab Switcher Logic
function switchTab(tabName) {
  const tabs = ['scraper', 'felo', 'mindmap'];
  tabs.forEach(t => {
    const btn = document.getElementById(`tab-${t}`);
    const panel = document.getElementById(`panel-${t}`);
    if (btn) btn.classList.remove('active');
    if (panel) panel.classList.remove('active');
  });

  const activeBtn = document.getElementById(`tab-${tabName}`);
  const activePanel = document.getElementById(`panel-${tabName}`);
  if (activeBtn) activeBtn.classList.add('active');
  if (activePanel) activePanel.classList.add('active');

  if (tabName === 'mindmap') {
    generateFeloMindmap();
  }
}

// Log Stream Utility for Agent Terminal
function logTerminal(message, type = 'info') {
  const terminal = document.getElementById('terminal-log');
  if (!terminal) return;

  const timeStr = new Date().toLocaleTimeString('de-DE', { hour12: false });
  const entry = document.createElement('div');
  entry.className = 'log-entry';

  let typeClass = 'log-type-info';
  let typeLabel = '[INFO]';
  if (type === 'success') { typeClass = 'log-type-success'; typeLabel = '[SUCCESS]'; }
  if (type === 'warn') { typeClass = 'log-type-warn'; typeLabel = '[WARN]'; }
  if (type === 'error') { typeClass = 'log-type-error'; typeLabel = '[ERROR]'; }
  if (type === 'felo') { typeClass = 'log-type-felo'; typeLabel = '[FELO]'; }

  entry.innerHTML = `<span class="log-time">[${timeStr}]</span> <span class="${typeClass}">${typeLabel}</span> ${escapeHtml(message)}`;
  terminal.appendChild(entry);
  terminal.scrollTop = terminal.scrollHeight;
}

function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Fetch Peptides from Database API
async function loadPeptides() {
  try {
    logTerminal('Lade Peptid-Datenbank vom Server...', 'info');
    const res = await fetch('/api/peptides');
    const result = await res.json();

    if (result.success) {
      peptidesData = result.data;
      renderTable(peptidesData);
      updateStatistics(peptidesData);
      logTerminal(`${peptidesData.length} Peptide mit Indikation & Dosierung geladen.`, 'success');
    } else {
      logTerminal('Fehler beim Laden der Datenbank: ' + result.error, 'error');
    }
  } catch (err) {
    logTerminal('Netzwerk- oder Serverfehler: ' + err.message, 'error');
  }
}

// Update Statistics Header
function updateStatistics(data) {
  const totalCountEl = document.getElementById('stat-total-count');
  const avgMwEl = document.getElementById('stat-avg-mw');

  if (totalCountEl) totalCountEl.textContent = data.length;

  if (avgMwEl) {
    if (data.length === 0) {
      avgMwEl.textContent = '0 Da';
    } else {
      const sumMw = data.reduce((acc, p) => acc + (parseFloat(p.molecularWeight) || 0), 0);
      const avg = (sumMw / data.length).toFixed(1);
      avgMwEl.textContent = `${avg} Da`;
    }
  }
}

// Render Table Rows with Indication and Dosage
function renderTable(data) {
  const tbody = document.getElementById('peptide-table-body');
  if (!tbody) return;

  if (data.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; padding: 30px; color: var(--text-muted);">
          <i class="fa-solid fa-folder-open" style="font-size: 24px; margin-bottom: 8px; color: var(--brand-orange);"></i>
          <br>Keine Peptide gefunden. Verwende den Web Scraper oder Felo AI Webseiten-Komplettausleser.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = data.map(p => {
    const indicationText = p.indication || 'Allgemeine Anwendung';
    const dosageText = p.dosage || 'Dosierung lt. Studie';

    return `
      <tr onclick="viewPeptideDetail('${p.id}')">
        <td style="font-family: var(--font-mono); font-size: 12px; color: var(--brand-orange-light); font-weight: 600;">${p.id}</td>
        <td>
          <div class="peptide-name">
            ${escapeHtml(p.name)}
          </div>
        </td>
        <td>
          <div class="peptide-seq-badge">${escapeHtml(p.sequence)}</div>
        </td>
        <td style="font-size: 13px; color: #e2e8f0; font-weight: 500; max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(indicationText)}">
          <i class="fa-solid fa-stethoscope" style="color: var(--brand-orange); margin-right: 4px;"></i>${escapeHtml(indicationText)}
        </td>
        <td style="font-size: 12px; color: #67e8f9; font-weight: 500; max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(dosageText)}">
          <i class="fa-solid fa-pills" style="margin-right: 4px;"></i>${escapeHtml(dosageText)}
        </td>
        <td style="font-family: var(--font-mono); font-weight: 600;">${p.molecularWeight ? p.molecularWeight + ' Da' : 'N/A'}</td>
        <td><span class="category-tag">${escapeHtml(p.category || 'General')}</span></td>
        <td onclick="event.stopPropagation();">
          <div class="action-btns">
            <button class="icon-btn" title="Details anzeigen" onclick="viewPeptideDetail('${p.id}')">
              <i class="fa-solid fa-eye"></i>
            </button>
            <button class="icon-btn delete" title="Löschen" onclick="deletePeptide('${p.id}')">
              <i class="fa-solid fa-trash"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// Filter Table dynamically
function filterTable() {
  const query = (document.getElementById('search-input').value || '').toLowerCase();
  const category = document.getElementById('category-filter').value;

  let filtered = peptidesData;

  if (query) {
    filtered = filtered.filter(p => 
      p.name.toLowerCase().includes(query) ||
      p.sequence.toLowerCase().includes(query) ||
      (p.indication && p.indication.toLowerCase().includes(query)) ||
      (p.dosage && p.dosage.toLowerCase().includes(query)) ||
      (p.synonyms && p.synonyms.some(s => s.toLowerCase().includes(query))) ||
      (p.bioactivity && p.bioactivity.toLowerCase().includes(query))
    );
  }

  if (category && category !== 'All') {
    filtered = filtered.filter(p => p.category === category);
  }

  renderTable(filtered);
}

// Quick Presets
function setPresetUrl(url) {
  const input = document.getElementById('target-url-input');
  if (input) input.value = url;
}

function setFeloUrl(url) {
  const input = document.getElementById('felo-url-input');
  if (input) input.value = url;
}

function setFeloQuery(q) {
  const input = document.getElementById('felo-query-input');
  if (input) input.value = q;
}

// Start Autonomous Web Scrape Process
async function startScrapeProcess() {
  const urlInput = document.getElementById('target-url-input');
  const modeSelect = document.getElementById('scrape-mode');
  const autosaveSelect = document.getElementById('scrape-autosave');
  const btn = document.getElementById('btn-start-scrape');

  const targetUrl = urlInput.value.trim();
  if (!targetUrl) {
    alert('Bitte gib eine gültige URL ein.');
    return;
  }

  const statusText = document.getElementById('agent-status-text');
  if (statusText) statusText.textContent = 'Agent Scraped Seite...';

  btn.disabled = true;
  btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Scraping läuft...`;

  logTerminal(`Starte HTTP GET & DOM Parsing für: ${targetUrl}`, 'warn');

  try {
    const response = await fetch('/api/scrape', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: targetUrl,
        mode: modeSelect.value,
        autoSave: autosaveSelect.value === 'true'
      })
    });

    const data = await response.json();

    if (data.success) {
      logTerminal(`Seiten-Titel: "${data.title}"`, 'info');
      logTerminal(`Agent hat ${data.discoveredCount} Peptid-Entität(en) extrahiert!`, 'success');

      if (autosaveSelect.value === 'true') {
        await loadPeptides();
      }
    } else {
      logTerminal(`Scraping Fehler: ${data.error}`, 'error');
    }
  } catch (err) {
    logTerminal(`Netzwerkfehler beim Scraping: ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="fa-solid fa-bolt"></i> Webseite komplett scannen`;
    if (statusText) statusText.textContent = 'Indikation & Dosierung Extraktion Aktiv';
  }
}

// Felo Complete Webpage Reader
async function startFeloPageFetch() {
  const urlInput = document.getElementById('felo-url-input');
  const btn = document.getElementById('btn-felo-fetch');
  const targetUrl = urlInput.value.trim();

  if (!targetUrl) {
    alert('Bitte gib eine Webseiten-URL ein.');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Felo Liest Webseite, Indikation & Dosierung...`;

  logTerminal(`Felo AI Liest komplette Webseite: ${targetUrl}`, 'felo');

  try {
    const res = await fetch('/api/felo/fetch-page', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: targetUrl, autoSave: true })
    });

    const data = await res.json();

    if (data.success) {
      logTerminal(`Felo AI: Titel "${data.title}"`, 'felo');
      logTerminal(data.summary, 'success');

      await loadPeptides();
    } else {
      logTerminal(`Felo AI Extraktion fehlgeschlagen: ${data.error}`, 'error');
    }
  } catch (err) {
    logTerminal(`Netzwerkfehler bei Felo Extraktion: ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="fa-solid fa-file-import"></i> ⚡ Felo AI: Alle Daten, Indikation & Dosierung Auslesen`;
  }
}

async function startFeloSearch() {
  const queryInput = document.getElementById('felo-query-input');
  const query = queryInput.value.trim();

  if (!query) {
    alert('Bitte gib einen Peptid-Namen oder Forschungsbegriff ein.');
    return;
  }

  logTerminal(`Felo AI Startet Recherche zu "${query}"...`, 'felo');

  try {
    const res = await fetch('/api/felo/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, autoAdd: true })
    });

    const data = await res.json();

    if (data.success) {
      logTerminal(data.summary, 'felo');
      logTerminal(`Felo AI: Peptid "${query}" erfolgreich in Datenbank aufgenommen!`, 'success');
      await loadPeptides();
    } else {
      logTerminal(`Felo AI Suche fehlgeschlagen: ${data.error}`, 'error');
    }
  } catch (err) {
    logTerminal(`Felo AI Netzwerkfehler: ${err.message}`, 'error');
  }
}

// Generate Felo Mindmap
async function generateFeloMindmap() {
  logTerminal('Generiere Felo Peptid Mindmap...', 'felo');

  try {
    const res = await fetch('/api/felo/mindmap', { method: 'POST' });
    const data = await res.json();

    if (data.success && data.data) {
      renderMindmapNodes(data.data.root);
      logTerminal('Felo Mindmap erfolgreich aufgebaut.', 'success');
    }
  } catch (err) {
    logTerminal('Fehler bei Mindmap-Generierung: ' + err.message, 'error');
  }
}

function renderMindmapNodes(rootNode) {
  const container = document.getElementById('mindmap-container');
  if (!container) return;

  container.innerHTML = `
    <div style="font-weight: 700; color: #fff; font-size: 16px; margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">
      <i class="fa-solid fa-database" style="color: var(--brand-orange);"></i> ${rootNode.name}
    </div>
  `;

  (rootNode.children || []).forEach(cat => {
    const catBlock = document.createElement('div');
    catBlock.className = 'mm-category-node';
    catBlock.innerHTML = `
      <div class="mm-cat-title">
        <i class="fa-solid fa-folder-tree"></i> ${escapeHtml(cat.name)} (${cat.children.length})
      </div>
      <div class="mm-items-grid">
        ${cat.children.map(item => `
          <div class="mm-item-card" onclick="viewPeptideDetail('${item.id}'); closeModal('mindmap-modal');">
            <i class="fa-solid fa-dna" style="color: var(--felo-cyan);"></i>
            <strong>${escapeHtml(item.name)}</strong>
            <span>${escapeHtml(item.sequence.substring(0, 8))}...</span>
          </div>
        `).join('')}
      </div>
    `;
    container.appendChild(catBlock);
  });
}

function openMindmapModal() {
  generateFeloMindmap();
  document.getElementById('mindmap-modal').classList.add('active');
}

// Analyze Single Sequence
async function analyzeCurrentSequence() {
  const seqInput = document.getElementById('analyze-seq-input');
  const seq = seqInput.value.trim().toUpperCase();

  if (!seq) {
    alert('Bitte gib eine Aminosäure-Sequenz ein.');
    return;
  }

  logTerminal(`Analysiere Sequenz ${seq}...`, 'info');

  try {
    const res = await fetch('/api/analyze-sequence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sequence: seq })
    });
    const result = await res.json();

    if (result.success) {
      const p = result.data;
      logTerminal(`Analyse abgeschlossen! MW: ${p.molecularWeight} Da | pI: ${p.isoelectricPoint} | Ladung: ${p.netCharge} | GRAVY: ${p.gravyIndex}`, 'success');
    } else {
      logTerminal(`Sequenz-Analyse Fehler: ${result.error}`, 'error');
    }
  } catch (err) {
    logTerminal(`Fehler: ${err.message}`, 'error');
  }
}

// Amino Acid Classification Helper
function getAAClass(aa) {
  const hydrophobic = ['A', 'V', 'I', 'L', 'M', 'F', 'Y', 'W'];
  const polar = ['S', 'T', 'N', 'Q'];
  const acidic = ['D', 'E'];
  const basic = ['R', 'K', 'H'];
  const special = ['C', 'G', 'P'];

  if (hydrophobic.includes(aa)) return 'aa-hydrophobic';
  if (polar.includes(aa)) return 'aa-polar';
  if (acidic.includes(aa)) return 'aa-acidic';
  if (basic.includes(aa)) return 'aa-basic';
  if (special.includes(aa)) return 'aa-special';
  return 'aa-hydrophobic';
}

// View Peptide Detail Modal
function viewPeptideDetail(id) {
  const pep = peptidesData.find(p => p.id === id);
  if (!pep) return;

  activePeptide = pep;

  document.getElementById('modal-pep-name').textContent = pep.name;
  document.getElementById('modal-pep-id').textContent = pep.id;
  document.getElementById('modal-pep-synonyms').textContent = (pep.synonyms || []).join(', ') || 'Keine Synonyme gelistet';
  
  document.getElementById('modal-pep-indication').textContent = pep.indication || 'Kein spezielles Anwendungsgebiet gelistet.';
  document.getElementById('modal-pep-dosage').textContent = pep.dosage || 'Keine Dosierungsangabe verfügbar.';

  document.getElementById('modal-prop-mw').textContent = `${pep.molecularWeight || 'N/A'} Da`;
  document.getElementById('modal-prop-pi').textContent = pep.isoelectricPoint !== undefined ? pep.isoelectricPoint : 'N/A';
  document.getElementById('modal-prop-charge').textContent = pep.netCharge !== undefined ? (pep.netCharge > 0 ? `+${pep.netCharge}` : pep.netCharge) : 'N/A';
  document.getElementById('modal-prop-halflife').textContent = pep.halfLife || 'Unbekannt';
  
  document.getElementById('modal-pep-bio').textContent = pep.bioactivity || 'Keine Bioaktivitätsbeschreibung vorhanden.';
  
  const sourceEl = document.getElementById('modal-pep-source');
  sourceEl.href = pep.sourceUrl || '#';
  sourceEl.textContent = pep.sourceUrl ? (pep.sourceUrl.startsWith('http') ? new URL(pep.sourceUrl).hostname : pep.sourceUrl) : 'Felo AI / Manuell';

  document.getElementById('modal-pep-scrapedat').textContent = `Erfasst: ${new Date(pep.scrapedAt || Date.now()).toLocaleDateString('de-DE')}`;

  const visualizer = document.getElementById('modal-aa-visualizer');
  visualizer.innerHTML = '';
  
  const seq = (pep.sequence || '').toUpperCase();
  for (let i = 0; i < seq.length; i++) {
    const aa = seq[i];
    const aaClass = getAAClass(aa);
    
    const block = document.createElement('div');
    block.className = `aa-block ${aaClass}`;
    block.title = `Residue ${i + 1}: ${aa}`;
    block.innerHTML = `${aa}<span class="index">${i + 1}</span>`;
    visualizer.appendChild(block);
  }

  document.getElementById('detail-modal').classList.add('active');
}

// Modal Control
function openAddModal() {
  document.getElementById('add-modal').classList.add('active');
}

function closeModal(modalId) {
  document.getElementById(modalId).classList.remove('active');
}

// Handle Manual Add Form Submit
async function handleManualAdd(e) {
  e.preventDefault();

  const name = document.getElementById('add-name').value.trim();
  const sequence = document.getElementById('add-sequence').value.trim();
  const indication = document.getElementById('add-indication').value.trim();
  const dosage = document.getElementById('add-dosage').value.trim();
  const category = document.getElementById('add-category').value;
  const formula = document.getElementById('add-formula').value.trim();
  const bioactivity = document.getElementById('add-bio').value.trim();

  try {
    const response = await fetch('/api/peptides', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        sequence,
        indication,
        dosage,
        category,
        formula,
        bioactivity,
        status: 'Verified',
        sourceUrl: 'Manuelle Erfassung'
      })
    });

    const data = await response.json();

    if (data.success) {
      logTerminal(`Neues Peptid "${name}" mit Anwendungsgebiet & Dosierung hinzugefügt.`, 'success');
      closeModal('add-modal');
      document.getElementById('add-peptide-form').reset();
      await loadPeptides();
    } else {
      alert('Fehler beim Speichern: ' + data.error);
    }
  } catch (err) {
    alert('Fehler: ' + err.message);
  }
}

// Delete Peptide
async function deletePeptide(id) {
  if (!confirm(`Soll das Peptid ${id} wirklich gelöscht werden?`)) return;

  try {
    const res = await fetch(`/api/peptides/${id}`, { method: 'DELETE' });
    const data = await res.json();

    if (data.success) {
      logTerminal(`Peptid ${id} wurde gelöscht.`, 'warn');
      await loadPeptides();
    } else {
      alert('Fehler: ' + data.error);
    }
  } catch (err) {
    alert('Fehler: ' + err.message);
  }
}

// Export Data (JSON / CSV / FASTA)
function exportData(format) {
  window.open(`/api/export?format=${format}`, '_blank');
  logTerminal(`Export-Datei im Format .${format.toUpperCase()} (Inkl. Indikation & Dosierung) wurde generiert.`, 'info');
}
