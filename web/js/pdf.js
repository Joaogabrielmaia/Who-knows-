/*
 * Exportação do guia em PDF (biblioteca pdfmake, carregada só quando o botão é usado).
 */

/* ============ PDF (pdfmake, carregado so quando precisa) ============ */
const PDFMAKE = 'https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.2.7/';
function carregarScript(src) {
  return new Promise((ok, err) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok;
    s.onerror = () => err(new Error('a biblioteca de PDF não carregou (verifique a internet)'));
    document.head.appendChild(s);
  });
}
function aviso(msg) {
  document.getElementById('aviso')?.remove();
  const d = document.createElement('div'); d.id = 'aviso'; d.textContent = msg; document.body.appendChild(d);
  setTimeout(() => d.remove(), 6000);
}
const limpaPdf = s => s.replace(/[‐-―]/g, '-').replace(/→/g, '->').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/ /g, ' ');
function runsPdf(no, est = {}) {  // inline do HTML -> pedacos de texto do pdfmake
  const out = [];
  no.childNodes.forEach(n => {
    if (n.nodeType === 3) { if (n.textContent) out.push({text: limpaPdf(n.textContent), ...est}); return; }
    if (n.nodeType !== 1) return;
    const tag = n.tagName;
    if (tag === 'STRONG') out.push(...runsPdf(n, {...est, bold: true}));
    else if (tag === 'EM') out.push(...runsPdf(n, {...est, italics: true}));
    else if (tag === 'CODE') out.push({text: limpaPdf(n.textContent), ...est, color: '#4338ca', background: '#f1efff'});
    else if (n.classList.contains('hip')) out.push({text: 'hipótese', ...est, bold: true, color: '#8a6100', background: '#fff3cd'});
    else out.push(...runsPdf(n, est));
  });
  return out;
}
function listaPdf(el) {
  const itens = [...el.children].map(li => {
    const filhos = [...li.children].filter(c => /^(UL|OL)$/.test(c.tagName));
    const txt = document.createElement('div');
    li.childNodes.forEach(n => { if (!(n.nodeType === 1 && /^(UL|OL)$/.test(n.tagName))) txt.appendChild(n.cloneNode(true)); });
    const base = {text: runsPdf(txt), margin: [0, 1, 0, 1]};
    return filhos.length ? {stack: [base, ...filhos.map(listaPdf)]} : base;
  });
  const key = el.tagName === 'OL' ? 'ol' : 'ul';
  return {[key]: itens, margin: [0, 2, 0, 8], markerColor: '#5b4ee8'};
}
function blocosPdf(html) {  // markdown ja convertido em HTML -> blocos do pdfmake
  const doc = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html'), out = [];
  doc.body.childNodes.forEach(n => {
    if (n.nodeType !== 1) return;
    const tag = n.tagName;
    if (tag === 'P') out.push({text: runsPdf(n), margin: [0, 0, 0, 8], lineHeight: 1.25});
    else if (tag === 'H4') out.push({text: runsPdf(n, {bold: true}), fontSize: 12, margin: [0, 10, 0, 5]});
    else if (tag === 'UL' || tag === 'OL') out.push(listaPdf(n));
    else if (tag === 'BLOCKQUOTE') out.push({text: runsPdf(n, {italics: true}), margin: [14, 0, 0, 8], color: '#3b3680'});
    else if (tag === 'PRE') out.push({table: {widths: ['*'], body: [[{text: limpaPdf(n.textContent), fontSize: 8.5, preserveLeadingSpaces: true, color: '#dfe5ff', margin: [6, 5, 6, 5]}]]},
      layout: {hLineWidth: () => 0, vLineWidth: () => 0, fillColor: () => '#161a30'}, margin: [0, 0, 0, 10]});
    else if (n.classList.contains('tbl')) {
      const linhas = [...n.querySelectorAll('tr')].map((tr, i) => [...tr.children].map(c =>
        ({text: runsPdf(c, i === 0 ? {bold: true, color: '#3a2fb5'} : {}), fontSize: 9.5, margin: [3, 3, 3, 3], lineHeight: 1.2})));
      out.push({table: {headerRows: 1, widths: linhas[0].map(() => '*'), body: linhas}, margin: [0, 2, 0, 12],
        layout: {hLineWidth: () => 0.5, vLineWidth: () => 0, hLineColor: () => '#e3e6f3',
                 fillColor: (r) => r === 0 ? '#f1efff' : (r % 2 === 0 ? '#fafaff' : null)}});
    }
  });
  return out;
}
const SECOES_PDF = [
  ['proposito', 'Propósito'],
  ['como funciona', 'Como funciona'],
  ['pontos de atencao', 'Pontos de atenção'],
  ['perguntas', 'Perguntas para o especialista'],
  ['testes', 'Testes sugeridos antes de alterar'],
];
const BORDA_FINA = {hLineWidth: () => 0.5, vLineWidth: () => 0, hLineColor: () => '#e3e6f3'};
const LINHA_TITULO = {
  canvas: [{type: 'line', x1: 0, y1: 0, x2: 499, y2: 0, lineWidth: 0.7, lineColor: '#e3e6f3'}],
  margin: [0, 0, 0, 8],
};

function tituloPdf(texto) {
  return {text: texto, fontSize: 15, bold: true, color: '#5b4ee8', margin: [0, 16, 0, 6]};
}

// Titulo + linha + primeiro bloco ficam juntos: o titulo nunca fica sozinho no fim da pagina.
function secaoPdf(titulo, blocos) {
  const [primeiro, ...resto] = blocos;
  if (primeiro && !primeiro.table) {
    return [{stack: [tituloPdf(titulo), LINHA_TITULO, primeiro], unbreakable: true}, ...resto];
  }
  return [tituloPdf(titulo), LINHA_TITULO, ...blocos];
}

function revisaoPdf(rev) {
  const linhas = REVISAO.map((item, i) => {
    const feito = rev.includes(i);
    return [
      {text: item, margin: [3, 3, 3, 3]},
      {text: feito ? 'Conferido' : 'Pendente', bold: true, margin: [3, 3, 3, 3], color: feito ? '#1f7a4d' : '#b45309'},
    ];
  });
  return [
    tituloPdf('Revisão humana'),
    {text: 'Este guia foi escrito por IA e precisa ser conferido por uma pessoa antes de ser usado como referência.', margin: [0, 0, 0, 8]},
    {table: {widths: ['*', 80], body: linhas}, layout: BORDA_FINA},
  ];
}

function capaPdf(d, a) {
  const metricas = [
    [Math.round(a.concentracao * 100) + '%', 'concentração no dono'],
    [String(a.bus_factor), 'bus factor'],
    [String(a.loc), 'linhas'],
    [String(a.complexidade), 'complexidade aprox.'],
  ];
  const situacaoDono = a.dono_ativo ? 'ainda ativo' : 'inativo desde ' + a.dono_ultimo_commit;
  return [
    {text: 'GUIA DE TRANSFERÊNCIA DE CONHECIMENTO', fontSize: 9, bold: true, color: '#7b6cf5', characterSpacing: 1},
    {text: limpaPdf(nomeCurto(a.arquivo)), fontSize: 24, bold: true, margin: [0, 4, 0, 2]},
    {text: limpaPdf(`${d.repo} · ${a.arquivo}`), fontSize: 10, color: '#6b7194', margin: [0, 0, 0, 12]},
    {
      table: {
        widths: ['*', '*', '*', '*'],
        body: [
          metricas.map(([valor]) => ({text: valor, fontSize: 17, bold: true, color: '#fff', margin: [8, 8, 8, 0]})),
          metricas.map(([, rotulo]) => ({text: rotulo, fontSize: 8.5, color: '#e1ddff', margin: [8, 0, 8, 8]})),
        ],
      },
      layout: {hLineWidth: () => 0, vLineWidth: () => 4, vLineColor: () => '#fff', fillColor: () => '#5b4ee8'},
    },
    {
      text: limpaPdf(`Risco ${nivelTxt(a.nivel).toLowerCase()} (${a.score} de 100). Dono principal: ${a.dono}, ` +
        `${Math.round(a.concentracao * 100)}% do código, ${situacaoDono}. ${a.n_autores} autores no total.`),
      margin: [0, 10, 0, 8],
    },
    {
      table: {
        widths: ['*'],
        body: [[{
          text: limpaPdf(`Rascunho escrito por IA (${d.modelo}) a partir do código e do histórico do git. ` +
            'Pode conter erros: confirme na revisão humana antes de confiar.'),
          fontSize: 9, color: '#5a52b3', margin: [8, 6, 8, 6],
        }]],
      },
      layout: {hLineWidth: () => 0, vLineWidth: () => 0, fillColor: () => '#f1efff'},
    },
  ];
}

async function baixarPdf(t, a) {
  if (!window.pdfMake) {
    await carregarScript(PDFMAKE + 'pdfmake.min.js');
    await carregarScript(PDFMAKE + 'vfs_fonts.js');
  }
  const d = t.dados;
  const sec = secoes(d.guias[a.arquivo]);

  const corpo = [];
  SECOES_PDF.forEach(([chave, titulo]) => {
    const blocos = sec[chave] ? blocosPdf(md(sec[chave])) : [{text: 'Seção não gerada.', italics: true}];
    corpo.push(...secaoPdf(titulo, blocos));
  });

  const definicao = {
    pageSize: 'A4',
    pageMargins: [48, 56, 48, 56],
    defaultStyle: {fontSize: 10.5, lineHeight: 1.2, color: '#1c2038'},
    info: {title: 'Guia de transferência de conhecimento - ' + nomeCurto(a.arquivo), author: 'WhoKnows'},
    footer: (pagina, total) => ({
      columns: [
        {text: `WhoKnows · ${d.repo}`, color: '#6b7194', fontSize: 8.5},
        {text: `Página ${pagina} de ${total}`, alignment: 'right', color: '#6b7194', fontSize: 8.5},
      ],
      margin: [48, 18, 48, 0],
    }),
    content: [...capaPdf(d, a), ...corpo, ...revisaoPdf(revisao(t, a))],
  };
  pdfMake.createPdf(definicao).download('guia_' + nomeCurto(a.arquivo).replace(/\W+/g, '_') + '.pdf');
}
