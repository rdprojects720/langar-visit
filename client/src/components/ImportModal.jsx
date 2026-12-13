import React, { useState } from 'react';
import { ArrowLeft, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { Btn, Modal } from './ui.jsx';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const pad = (n) => String(n).padStart(2, '0');
// Excel dates come back as Date objects (or as dd/mm/yyyy text); the server wants YYYY-MM-DD
function cellValue(v) {
  if (v instanceof Date) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  if (typeof v === 'string') {
    const m = v.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
    return v.trim();
  }
  return v === null || v === undefined ? '' : String(v);
}

// columns: [{ key, label, aliases?: [], example }]  — the file's first row must hold the column names
export default function ImportModal({ title, endpoint, columns, notes, onClose, onDone }) {
  const { notify } = useApp();
  const [rows, setRows] = useState(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const template = async () => {
    try {
      const { default: write } = await import('write-excel-file/browser');
      const ex = Array.from({ length: 2 }, (_, i) => columns.map((c) => (Array.isArray(c.example) ? c.example[i] ?? '' : c.example ?? '')));
      await write([columns.map((c) => c.label), ...ex]).toFile(`${norm(title) || 'import'}-template.xlsx`);
    } catch (e) { notify('Could not create the template: ' + e.message, 'err'); }
  };

  const pickFile = async (file) => {
    if (!file) return;
    setResult(null);
    try {
      const { readSheet } = await import('read-excel-file/browser');
      const data = await readSheet(file);
      if (!data.length) throw new Error('The file is empty');
      const head = data[0].map(norm);
      const idx = {};
      for (const c of columns) {
        const names = [c.label, c.key, ...(c.aliases || [])].map(norm);
        idx[c.key] = head.findIndex((h) => names.includes(h));
      }
      const need = columns.filter((c) => c.required).filter((c) => idx[c.key] < 0);
      if (need.length) throw new Error(`Column not found: ${need.map((c) => c.label).join(', ')}. Download the template to see the exact column names.`);
      const out = data.slice(1)
        .filter((r) => r.some((v) => v !== null && v !== '' && v !== undefined))
        .map((r) => Object.fromEntries(columns.map((c) => [c.key, idx[c.key] >= 0 ? cellValue(r[idx[c.key]]) : ''])));
      if (!out.length) throw new Error('No data rows found under the heading row');
      setRows(out);
      setFileName(file.name);
    } catch (e) { setRows(null); notify(e.message || 'Could not read the file', 'err'); }
  };

  const send = async () => {
    setBusy(true);
    try {
      const r = await api(endpoint, { method: 'POST', body: { rows } });
      setResult(r);
      if (r.created) onDone?.();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  return (
    <Modal title={`Import ${title} from Excel`} onClose={onClose}>
      <div className="stack">
        {!result && (
          <>
            <div className="banner info"><FileSpreadsheet /><div>
              <b>1.</b> Download the template and fill it in (first row = column names).<br />
              <b>2.</b> Choose the file. Check the preview.<br />
              <b>3.</b> Import. Rows that already exist are skipped.
              {notes && <div style={{ marginTop: 6 }}>{notes}</div>}
            </div></div>
            <Btn kind="ghost" onClick={template}><Download size={18} /> Download template (.xlsx)</Btn>
            <label className="drop">
              <input type="file" accept=".xlsx" onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
              <Upload size={22} style={{ verticalAlign: -5 }} /> {fileName ? `${fileName} · choose another` : 'Choose Excel file (.xlsx)'}
            </label>
            {rows && (
              <>
                <b>{rows.length} row{rows.length === 1 ? '' : 's'} ready to import</b>
                <div className="tablewrap"><table className="t">
                  <thead><tr>{columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
                  <tbody>{rows.slice(0, 5).map((r, i) => <tr key={i}>{columns.map((c) => <td key={c.key}>{r[c.key]}</td>)}</tr>)}</tbody>
                </table></div>
                {rows.length > 5 && <span className="muted">…and {rows.length - 5} more</span>}
                <Btn busy={busy} onClick={send}><Upload size={18} /> Import {rows.length} row{rows.length === 1 ? '' : 's'}</Btn>
              </>
            )}
          </>
        )}
        {result && (
          <>
            <div className={`banner ${result.created ? 'ok' : 'warn'}`}><div>
              <b>{result.created} added</b>
              {result.skipped > 0 && <> · {result.skipped} already existed (skipped)</>}
              {result.failed > 0 && <> · {result.failed} had problems</>}
            </div></div>
            {result.errors?.length > 0 && (
              <div className="errlist">{result.errors.map((e, i) => <div key={i}><b>Row {e.row}:</b> {e.message}</div>)}</div>
            )}
            <div className="row">
              <Btn block={false} kind="line" onClick={() => { setResult(null); setRows(null); setFileName(''); }}><ArrowLeft size={18} /> Import another</Btn>
              <div className="grow"><Btn onClick={onClose}>Done</Btn></div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
