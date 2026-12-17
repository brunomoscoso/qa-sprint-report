import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { mkdtemp, mkdir, copyFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { buildQueries } from '../src/queries/registry.js';
import { validateQueries } from '../src/config/queries.js';
import { readExcelExports } from '../src/processors/excelProcessor.js';

const config = {
  project: 'APPLICAT DELIV AND OPTIMIZATION', sprint: 'APP', sprintsID: [{ id: 9001 }],
  currentSprintNumber: '2612', previousSprintNumber: '2611',
  sprintStart: '2026-12-17', sprintEnd: '2026-12-31',
};

test('caminhos curtos no diretório reportado, sem misturar projetos ou sprints', () => {
  const configs = [config,
    { ...config, sprintsID: [{ id: 9002 }], sprintStart: '2026-12-02', sprintEnd: '2026-12-16' },
    { ...config, project: 'Projeto muito longo '.repeat(20), currentSprintNumber: 'A'.repeat(100) },
  ];
  const queries = validateQueries(buildQueries(configs));
  const root = String.raw`C:\Users\ViníciusEmilianoMont\Documents\qa-sprint-report\downloads\current`;
  for (const query of queries) {
    assert.equal(query.id.length, 26);
    assert.ok(path.win32.join(root, query.folder, query.id, `${query.id}.xlsx`).length < 180);
    assert.equal(query.sprintConfig?.project.trim(), query.project);
  }
  assert.equal(queries.length, 24);
  assert.equal(new Set(queries.map(query => `${query.folder}/${query.id}`)).size, 24);
  assert.deepEqual(buildQueries([config]), queries.slice(0, 8));
  for (const config of configs) {
    const sprintQueries = buildQueries([config]).filter(query => query.folder.startsWith('stories-') && query.folder !== 'stories-carried-over');
    assert.equal(new Set(sprintQueries.map(query => query.id)).size, 1);
  }
});

test('leitor abre Excel em caminho com mais de 260 caracteres e mantém o caminho original',
  { skip: process.platform !== 'win32' }, async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'qa-long-path-'));
    const fixture = path.join(root, 'fixture.xlsx');
    // Cria um XLSX mínimo numa pasta curta, depois copia-o para o cenário do erro.
    await promisify(execFile)('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::Open($env:QA_XLSX_FIXTURE, 'Create')
try {
  $entries = @{
    'xl/workbook.xml' = '<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Issue Navigator" r:id="rId1"/></sheets></workbook>'
    'xl/_rels/workbook.xml.rels' = '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'
    'xl/worksheets/sheet1.xml' = '<worksheet><sheetData><row><c r="A1" t="inlineStr"><is><t>Key</t></is></c><c r="B1" t="inlineStr"><is><t>Summary</t></is></c><c r="C1" t="inlineStr"><is><t>Story Points</t></is></c></row><row><c r="A2" t="inlineStr"><is><t>APP-1</t></is></c><c r="B2" t="inlineStr"><is><t>Teste</t></is></c><c r="C2"><v>8</v></c></row></sheetData></worksheet>'
  }
  foreach ($name in $entries.Keys) {
    $writer = [System.IO.StreamWriter]::new($archive.CreateEntry($name).Open())
    try { $writer.Write($entries[$name]) } finally { $writer.Dispose() }
  }
} finally { $archive.Dispose() }
`], { windowsHide: true, env: { ...process.env, QA_XLSX_FIXTURE: fixture } });
    const directory = path.join(root, 'weekly-test-executions-dev', 'a'.repeat(90));
    await mkdir(directory, { recursive: true });
    const file = path.join(directory, `${'b'.repeat(110)}.xlsx`);
    assert.ok(file.length > 260);
    await copyFile(fixture, file);
    const query = buildQueries([config])[0]!;
    await writeFile(path.join(directory, 'query.json'), JSON.stringify(query));
    const exports = await readExcelExports(directory);
    assert.equal(exports.length, 1);
    assert.equal(exports[0]!.file, file);
    assert.equal(exports[0]!.issues[0]!.storyPoints, 8);
    assert.equal(exports[0]!.query.blockId, query.blockId);
  });
