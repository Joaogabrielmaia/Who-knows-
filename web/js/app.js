/*
 * Aplicação: abas de navegador, tela inicial, progresso, visão geral e guias.
 */

/* ============ estado ============ */
const SECOES = [
  {k: 'proposito', t: 'Propósito', ic: 'book'},
  {k: 'como funciona', t: 'Como funciona', ic: 'flow'},
  {k: 'pontos de atencao', t: 'Pontos de atenção', ic: 'alert'},
  {k: 'perguntas', t: 'Perguntas', ic: 'help'},
  {k: 'testes', t: 'Testes', ic: 'flask'},
  {k: 'revisao', t: 'Revisão', ic: 'shield'}
];
const REVISAO = [
  'Li o código e o propósito descrito bate com ele',
  'Confirmei (ou descartei) cada ponto de atenção',
  'Enviei as perguntas para quem conhece o sistema',
  'Registrei os testes sugeridos no backlog'
];
const PESO_ROT = {concentracao: 'Concentração de autoria', dono_inativo: 'Autoria com pessoas inativas', complexidade: 'Complexidade aproximada', tamanho: 'Tamanho (linhas)'};
let config = {modelo: '', tem_chave: true};
let recentes = [];
let tabs = [], ativa = 0, seq = 0, topEscolhido = +lsGet('wk:top', '3');
const TOPS = [{n: 1, t: 'Rápido', d: '1 arquivo'}, {n: 3, t: 'Padrão', d: '3 arquivos'}, {n: 5, t: 'Completo', d: '5 arquivos'}];

const aba = () => tabs.find(t => t.id === ativa);
function novaAba(ativar = true) {
  const t = {id: ++seq, tipo: 'nova', titulo: 'Nova guia', valor: '', erro: '', pop: false};
  tabs.push(t); if (ativar) ativa = t.id; atualizarRecentes(); render(); return t;
}
function fechar(id) {
  const i = tabs.findIndex(t => t.id === id); if (i < 0) return;
  clearInterval(tabs[i].timer); tabs.splice(i, 1);
  if (!tabs.length) return novaAba();
  if (ativa === id) ativa = tabs[Math.max(0, i - 1)].id;
  render();
}
function atualizarRecentes() { get('/api/recentes').then(r => { recentes = r; if (aba()?.tipo === 'nova') renderView(); }).catch(() => {}); }

/* ============ barra de abas ============ */
function renderStrip() {
  $('strip').innerHTML = tabs.map(t => {
    const ic = t.tipo === 'rodando' ? '<span class="spin"></span>' :
      t.tipo === 'erro' ? `<span style="color:#ff8a8a">${I('alert', 15)}</span>` :
      t.tipo === 'analise' ? I('file', 15) : I('search', 15);
    return `<div class="tab ${t.id === ativa ? 'on' : ''}" data-t="${t.id}">${ic}<span class="tt">${E(t.titulo)}</span>
      <button class="x" data-x="${t.id}" title="Fechar guia">${I('x', 13)}</button></div>`;
  }).join('') + `<button id="novaTab" title="Nova guia">${I('plus', 18)}</button>`;
  document.querySelectorAll('.tab').forEach(el => el.onclick = e => {
    if (e.target.closest('.x')) return fechar(+el.dataset.t);
    ativa = +el.dataset.t; render();
  });
  $('novaTab').onclick = () => novaAba();
}
function render() { renderStrip(); renderView(); document.title = (aba()?.titulo || 'WhoKnows') + ' - WhoKnows'; }

/* ============ nova guia ============ */
function viewNova(t) {
  const top = TOPS.find(x => x.n === topEscolhido) || TOPS[1];
  const atalhos = recentes.length ? `<div class="atalhos"><h4>Análises recentes</h4>${recentes.map(r => `
    <button class="atalho" data-id="${r.id}"><div class="av" style="background:${tom(r.repo)}">${E(r.repo[0].toUpperCase())}</div>
    <span>${E(r.repo)}</span><small>${r.guias} guia${r.guias === 1 ? '' : 's'}</small></button>`).join('')}</div>` : '';
  const erro = t.erro ? `<div class="erro-linha">${E(t.erro)}</div>` : (!config.tem_chave ?
    `<div class="erro-linha">Chave da Groq não encontrada. Preencha <b>GROQ_API_KEY</b> no arquivo <b>.env</b> e reinicie o WhoKnows.</div>` : '');
  return `<div class="home">
    <div class="brand"><div class="logo">${LOGO}</div><h1>WhoKnows</h1></div>
    <p class="tag">Descubra quem conhece o seu código antes que seja tarde.</p>
    <div class="omniwrap">
      <form class="omni" id="omni">
        <span class="lead">${I('github', 22)}</span>
        <input id="repo" type="text" autocomplete="off" spellcheck="false" placeholder="Cole a URL de um repositório do GitHub ou o caminho de uma pasta" value="${E(t.valor)}">
        <button type="button" class="cfg" id="cfg" title="Quantos arquivos recebem guia de IA">${I('spark', 16)}<span class="lbl">Guias de IA: ${top.d}</span>${I('chev', 14)}</button>
        <button class="go" id="go" ${config.tem_chave ? '' : 'disabled'} title="Analisar">${I('arrow', 20)}</button>
      </form>
      ${t.pop ? `<div class="pop" id="pop">
        <h3>Guias de IA</h3>
        <p>O WhoKnows calcula o risco de todos os arquivos sozinho, sem IA. Depois, a IA lê o código dos arquivos mais arriscados e escreve um guia para cada um: o que o arquivo faz, onde estão os problemas, o que perguntar a quem conhece e quais testes criar antes de mexer.</p>
        <div class="seg">${TOPS.map(x => `<button data-top="${x.n}" class="${x.n === topEscolhido ? 'on' : ''}">${x.t}<small>${x.d}</small></button>`).join('')}</div>
        <p style="margin:12px 0 0">Mais arquivos deixa a análise mais completa, mas demora mais e gasta mais da cota gratuita da Groq. Os outros arquivos você pode gerar depois, com um clique.</p>
      </div>` : ''}
    </div>
    ${erro}
    <div class="sugs">
      <button class="sug" id="sgEx"><div class="ico">${I('github', 18)}</div><div><b>Experimentar com um projeto real</b><span>Preenche com jazzband/tablib</span></div></button>
      <button class="sug" id="sgCalc"><div class="ico">${I('calc', 18)}</div><div><b>Como o risco é calculado</b><span>Os 4 fatores e seus pesos</span></div></button>
    </div>
    ${atalhos}
  </div>`;
}
function bindNova(t) {
  const inp = $('repo');
  inp.oninput = () => t.valor = inp.value;
  $('omni').onsubmit = e => { e.preventDefault(); iniciar(t); };
  $('cfg').onclick = () => { t.pop = !t.pop; renderView(); };
  document.querySelectorAll('[data-top]').forEach(b => b.onclick = () => { topEscolhido = +b.dataset.top; lsSet('wk:top', topEscolhido); t.pop = false; renderView(); });
  $('sgEx').onclick = () => { t.valor = 'https://github.com/jazzband/tablib'; t.erro = ''; renderView(); };
  $('sgCalc').onclick = modalCalculo;
  document.querySelectorAll('.atalho').forEach(b => b.onclick = () => abrirSalva(b.dataset.id, t));
  if (!t.pop && !('foco' in t)) { inp.focus(); t.foco = 1; }
}

/* ============ iniciar analise e progresso ============ */
async function iniciar(t) {
  const repo = t.valor.trim();
  if (!repo) { t.erro = 'Cole a URL de um repositório (ou o caminho de uma pasta).'; return renderView(); }
  t.erro = '';
  const r = await post('/api/analisar', {repo, top: topEscolhido}).catch(() => ({erro: 'Não consegui falar com o servidor local.'}));
  if (r.erro) { t.erro = r.erro; return renderView(); }
  Object.assign(t, {tipo: 'rodando', jobId: r.id, repoIn: repo, inicio: Date.now(), st: {log: [], etapa: 0},
    titulo: repo.replace(/\/+$/, '').replace(/\.git$/, '').split(/[\\/]/).pop() || repo});
  t.timer = setInterval(() => acompanhar(t), 1000);
  render();
}
async function acompanhar(t) {
  let s; try { s = await get('/api/status?id=' + t.jobId); } catch (e) { return; }
  t.st = s;
  if (s.estado === 'rodando') { if (ativa === t.id) renderView(true); return; }
  clearInterval(t.timer);
  if (s.estado === 'erro') { t.tipo = 'erro'; t.erroMsg = s.erro || 'Erro na análise.'; return render(); }
  t.dados = await get('/api/analise?id=' + t.jobId);
  abrirResultado(t);
}
function abrirResultado(t) {
  Object.assign(t, {tipo: 'analise', titulo: t.dados.repo, pagina: 'geral', filtro: 'TODOS', sel: 0, secao: 'proposito', gerando: false});
  atualizarRecentes(); render(); $('view').scrollTop = 0;
}
async function abrirSalva(id, t) {
  try { t.dados = await get('/api/analise?id=' + id); } catch (e) { t.erro = 'Não consegui abrir essa análise.'; return renderView(); }
  abrirResultado(t);
}
function viewProgresso(t) {
  const s = t.st || {log: [], etapa: 0}, seg = Math.floor((Date.now() - t.inicio) / 1000);
  const passos = [
    {n: 'Obter o repositório', d: /^https?:/.test(t.repoIn) ? 'Clonando com o histórico completo do git' : 'Abrindo a pasta local'},
    {n: 'Ler o histórico e calcular o risco', d: 'Autoria, donos ativos e inativos, complexidade, truck factor'},
    {n: 'IA escrevendo os guias', d: s.guia_n ? `Arquivo ${s.guia_i || 0} de ${s.guia_n}` : 'Aguardando'}
  ];
  return `<div class="prog"><div class="pcard">
    <h2>Analisando ${E(t.titulo)}</h2>
    <div class="sub">${I('clock', 14)} ${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')} · isso acontece de verdade, repositórios grandes demoram mais</div>
    ${passos.map((p, i) => `<div class="passo ${i < s.etapa ? 'ok' : i === s.etapa ? 'on' : ''}">
      <div class="bola">${i < s.etapa ? I('check', 16) : i === s.etapa ? '<span class="spin"></span>' : i + 1}</div>
      <div><b>${p.n}</b><small>${E(p.d)}</small></div></div>`).join('')}
    <div class="logbox" id="logbox">${s.log.map(l => `<div>› ${E(l)}</div>`).join('')}</div>
  </div></div>`;
}
function viewErro(t) {
  return `<div class="prog"><div class="pcard"><h2>Não foi possível analisar</h2>
    <div class="sub">${E(t.repoIn)}</div>
    <div class="erro-linha" style="max-width:none">${E(t.erroMsg)}</div>
    <button class="pbtn" id="voltar">Tentar outro repositório</button></div></div>`;
}

/* ============ resultado ============ */
function viewAnalise(t) {
  const d = t.dados;
  return `<div class="res"><div class="wrap">
    <div class="rhead">
      <div><h1>${E(d.repo)}</h1><p>Radar de dívida de conhecimento · último commit do projeto em ${E(d.data_ref)} · ${d.arquivos.length} arquivos analisados</p></div>
      <div class="nav">
        <button data-pg="geral" class="${t.pagina === 'geral' ? 'on' : ''}">${I('dash', 16)} Visão geral</button>
        <button data-pg="arquivos" class="${t.pagina === 'arquivos' ? 'on' : ''}">${I('file', 16)} Arquivos e guias</button>
      </div>
      <button class="btn pri" id="nova">${I('plus', 16)} Nova análise</button>
    </div>
    ${t.pagina === 'geral' ? viewGeral(d) : viewArquivos(t)}
  </div></div>`;
}
function viewGeral(d) {
  const A = d.arquivos, n = A.length, c = {ALTO: 0, MEDIO: 0, BAIXO: 0};
  A.forEach(a => c[a.nivel]++);
  const [tf, quem] = d.truck_factor, top1 = A[0];
  const donos = {};
  A.forEach(a => { (donos[a.dono] ||= {n: 0, ativo: a.dono_ativo, ult: a.dono_ultimo_commit}).n++; });
  const lista = Object.entries(donos).sort((a, b) => b[1].n - a[1].n).slice(0, 6), maxN = lista[0][1].n;
  const pct = x => Math.round(x * 100);
  const inat = top1.dono_ativo ? 'ativo no projeto' : `sem commits desde ${E(top1.dono_ultimo_commit)}`;
  return `
  <div class="kpis">
    <div class="kc"><div class="top">Truck factor <span class="chip">${I('users', 17)}</span></div>
      <div class="val">${tf} <small>${tf === 1 ? 'pessoa' : 'pessoas'}</small></div>
      <div class="nt">Se saírem, mais da metade dos arquivos fica sem ninguém que os conheça bem: ${E(quem.join(', '))}.</div></div>
    <div class="kc"><div class="top">Arquivos com risco alto <span class="chip r">${I('alert', 17)}</span></div>
      <div class="val">${c.ALTO} <small>de ${n}</small></div>
      <div class="stack"><i style="width:${c.ALTO / n * 100}%;background:var(--alto)"></i><i style="width:${c.MEDIO / n * 100}%;background:var(--medio)"></i><i style="width:${c.BAIXO / n * 100}%;background:var(--baixo)"></i></div>
      <div class="nt">${c.ALTO} alto · ${c.MEDIO} médio · ${c.BAIXO} baixo</div></div>
    <div class="kc"><div class="top">Dono principal inativo <span class="chip o">${I('clock', 17)}</span></div>
      <div class="val">${d.pct_dono_inativo}<small>%</small></div>
      <div class="stack"><i style="width:${d.pct_dono_inativo}%;background:var(--medio)"></i></div>
      <div class="nt">dos arquivos foram escritos principalmente por quem não faz commit há mais de ${d.dias_inativo} dias. ${d.autores_ativos} de ${d.autores_total} autores seguem ativos.</div></div>
    <div class="kc"><div class="top">Guias escritos pela IA <span class="chip g">${I('spark', 17)}</span></div>
      <div class="val">${Object.keys(d.guias).length} <small>guias</small></div>
      <div class="nt">Modelo ${E(d.modelo)}. Abra "Arquivos e guias" para ler, revisar ou gerar os guias dos outros arquivos.</div></div>
  </div>
  <div class="row2">
    <div class="panel"><h3>O que isso significa</h3><p class="hint">Resumo em linguagem simples, calculado a partir do histórico do git.</p>
      <p class="txt">O arquivo mais crítico é <b>${E(top1.arquivo)}</b> (risco ${top1.score}): ${pct(top1.concentracao)}% do que foi escrito nele é de <b>${E(top1.dono)}</b>, ${inat}.</p>
      <p class="txt">Se <b>${tf} ${tf === 1 ? 'pessoa' : 'pessoas'}</b> deixasse${tf === 1 ? '' : 'm'} o projeto, mais da metade dos arquivos ficaria sem um responsável claro.</p>
      <p class="txt">Em <b>${d.pct_dono_inativo}%</b> dos arquivos, quem mais escreveu já não participa do projeto. Qualquer mudança nesses arquivos é mais lenta e arriscada, porque ninguém consegue explicar por que o código é como é.</p></div>
    <div class="panel"><h3>Quem concentra o conhecimento</h3><p class="hint">Quantos arquivos têm cada pessoa como dona principal.</p>
      ${lista.map(([nome, v]) => `<div class="barline"><span class="nm" title="${E(nome)}">${E(nome)}</span>
        <div class="tr"><i class="${v.ativo ? '' : 'inat'}" style="width:${v.n / maxN * 100}%"></i></div>
        <span class="vl">${v.n} arq. · ${v.ativo ? 'ativo' : 'inativo'}</span></div>`).join('')}
      <div class="lg"><span><i style="background:var(--pri)"></i>ativo</span><span><i style="background:var(--medio)"></i>inativo</span></div></div>
  </div>
  <div class="row2" style="grid-template-columns:1fr 1fr">
    <div class="panel"><h3>Os 6 arquivos mais arriscados</h3><p class="hint">Clique para abrir o arquivo e o guia.</p>
      ${A.slice(0, 6).map((a, i) => `<div class="barline click" data-abrir="${i}"><span class="nm" title="${E(a.arquivo)}">${E(nomeCurto(a.arquivo))}</span>
        <div class="tr"><i style="width:${a.score}%;background:${cor(a.nivel)}"></i></div><span class="vl">${a.score}</span></div>`).join('')}</div>
    <div class="panel"><h3>Como o score é calculado</h3><p class="hint">De 0 a 100, só com dados do git. A IA não participa do cálculo.</p>
      ${Object.entries(d.pesos).map(([k, v]) => `<div class="barline" style="grid-template-columns:190px 1fr auto"><span class="nm">${PESO_ROT[k]}</span>
        <div class="tr"><i style="width:${v * 100 * 2.4}%"></i></div><span class="vl" style="min-width:40px">${Math.round(v * 100)}%</span></div>`).join('')}
      <p class="hint" style="margin:12px 0 0">Alto a partir de 60, médio a partir de 40.</p></div>
  </div>`;
}
function filtrados(t) {
  const A = t.dados.arquivos.map((a, i) => ({a, i}));
  return t.filtro === 'TODOS' ? A : A.filter(x => x.a.nivel === t.filtro);
}
function reviewKey(t, a) { return `wk:rev:${t.dados.id}:${a.arquivo}`; }
function revisao(t, a) { try { return JSON.parse(lsGet(reviewKey(t, a), '[]')); } catch (e) { return []; } }
function viewArquivos(t) {
  const d = t.dados, vis = filtrados(t), cnt = n => d.arquivos.filter(a => a.nivel === n).length;
  if (!vis.some(x => x.i === t.sel) && vis.length) t.sel = vis[0].i;
  const a = d.arquivos[t.sel];
  const fl = [['TODOS', 'Todos', d.arquivos.length], ['ALTO', 'Alto', cnt('ALTO')], ['MEDIO', 'Médio', cnt('MEDIO')], ['BAIXO', 'Baixo', cnt('BAIXO')]];
  return `<div class="split">
    <div class="lista"><h3>Arquivos por risco de conhecimento</h3>
      <div class="filtros">${fl.map(([k, l, n]) => `<button data-fl="${k}" class="${t.filtro === k ? 'on' : ''}">${l} ${n}</button>`).join('')}</div>
      <div class="itens">${vis.map(({a: x, i}) => {
        const g = d.guias[x.arquivo], ok = g && revisao(t, x).length === REVISAO.length;
        return `<button class="fi ${i === t.sel ? 'on' : ''}" data-sel="${i}"><span class="rk">${i + 1}</span>
          <span class="tx"><b><span>${E(nomeCurto(x.arquivo))}</span>${g ? `<span class="mini ${ok ? 'ok' : ''}" title="${ok ? 'Guia revisado' : 'Guia gerado, falta revisar'}">${I(ok ? 'shield' : 'spark', 13)}</span>` : ''}</b>
          <small>${E(x.dono)} · ${x.dono_ativo ? 'ativo' : 'inativo'}</small></span>
          <span class="sc ${x.nivel}">${x.score}</span></button>`;
      }).join('') || '<div class="vazio" style="color:#9ca4c8">Nenhum arquivo neste nível.</div>'}</div>
    </div>
    <div class="det">${a ? viewDetalhe(t, a) : ''}</div>
  </div>`;
}
function viewDetalhe(t, a) {
  const d = t.dados, g = d.guias[a.arquivo];
  const hero = `<div class="hero"><div class="l1"><div><small class="k">Arquivo</small><h2>${E(nomeCurto(a.arquivo))}</h2><div class="path">${E(a.arquivo)}</div></div>
      <div class="acoes"><span class="badge"><i style="background:${cor(a.nivel)}"></i>Risco ${nivelTxt(a.nivel).toLowerCase()} · ${a.score}</span>
        ${g ? `<button class="btn glass" id="baixar">${I('down', 15)} Baixar guia em PDF</button>` : ''}</div></div>
    <div class="dono">Dono principal: <b>${E(a.dono)}</b> (${Math.round(a.concentracao * 100)}% do código)
      <span class="st ${a.dono_ativo ? 'a' : 'i'}">${a.dono_ativo ? 'ativo' : 'inativo desde ' + E(a.dono_ultimo_commit)}</span></div>
    <div class="tiles">
      <div class="tile"><b>${Math.round(a.concentracao * 100)}%</b><span>concentração no dono</span></div>
      <div class="tile"><b>${a.bus_factor}</b><span>bus factor (pessoas p/ cobrir 50%)</span></div>
      <div class="tile"><b>${a.loc}</b><span>linhas</span></div>
      <div class="tile"><b>${a.complexidade}</b><span>complexidade aprox.</span></div></div>
    <div class="chips">${a.autores.map(([n, p]) => `<span>${E(n)} ${p}%</span>`).join('')}<span>${a.n_autores} autores no total</span></div></div>`;
  if (!g) {
    return hero + `<div class="conteudo"><div class="corpo"><div class="vazio"><div style="color:var(--pri)">${I('spark', 38)}</div>
      <h3>Este arquivo ainda não tem guia</h3>
      <p>A IA vai ler o código e o histórico de ${E(nomeCurto(a.arquivo))} e escrever o guia: propósito, como funciona, pontos de atenção, perguntas para o especialista e testes sugeridos.</p>
      ${t.erroGuia ? `<div class="erro-linha" style="color:#8a1f1f;background:#fdecec;border-color:#f3c4c4;margin:0 auto 16px">${E(t.erroGuia)}</div>` : ''}
      <button class="btn pri" id="gerar" ${t.gerando ? 'disabled' : ''}>${t.gerando ? '<span class="spin"></span> Gerando, pode levar até 1 minuto...' : I('spark', 16) + ' Gerar guia com IA'}</button></div></div></div>`;
  }
  const sec = secoes(g), rev = revisao(t, a);
  const atual = SECOES.some(s => s.k === t.secao) ? t.secao : 'proposito';
  let corpo;
  if (atual === 'revisao') {
    corpo = `<div class="rev"><h3>Revisão humana do guia</h3>
      <p>Este guia foi escrito por IA a partir do código e do histórico do git. A IA pode errar ou inventar detalhes. Confira cada item abaixo; quando todos estiverem marcados, o guia deixa de ser um rascunho e passa a ser um documento revisado por uma pessoa.</p>
      ${REVISAO.map((r, i) => `<label class="chk ${rev.includes(i) ? 'on' : ''}"><input type="checkbox" data-rv="${i}" ${rev.includes(i) ? 'checked' : ''}> ${r}</label>`).join('')}
      <div class="rbar"><i style="width:${rev.length / REVISAO.length * 100}%"></i></div>
      <div style="font-size:13.5px;color:var(--mut)">${rev.length === REVISAO.length ? 'Guia revisado.' : `${rev.length} de ${REVISAO.length} itens conferidos. Status: rascunho.`}</div></div>`;
  } else {
    corpo = `<div class="aviso-ia">${I('spark', 16)} Escrito por IA (${E(d.modelo)}). Rascunho: confirme na aba Revisão antes de confiar.</div>
      <div class="md">${sec[atual] ? md(sec[atual]) : '<p>Esta seção não foi gerada. Tente gerar o guia de novo.</p>'}</div>`;
  }
  return hero + `<div class="conteudo"><div class="ctop">
      <div class="secs">${SECOES.map(s => `<button data-sc="${s.k}" class="${atual === s.k ? 'on' : ''}">${I(s.ic, 15)} ${s.t}</button>`).join('')}</div>
    </div>
    <div class="corpo">${corpo}</div></div>`;
}
function secoes(g) {  // separa o markdown da IA em uma entrada por secao
  const out = {}, partes = g.split(/^##\s+/m).slice(1);
  partes.forEach(p => {
    const nl = p.indexOf('\n'), tit = (nl < 0 ? p : p.slice(0, nl)).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    const corpo = nl < 0 ? '' : p.slice(nl + 1).trim();
    const k = tit.startsWith('proposito') ? 'proposito' : tit.startsWith('como funciona') ? 'como funciona' :
      tit.startsWith('pontos') ? 'pontos de atencao' : tit.startsWith('perguntas') ? 'perguntas' : tit.startsWith('testes') ? 'testes' : null;
    if (k) out[k] = corpo;
  });
  if (!Object.keys(out).length) out.proposito = g;  // IA fora do formato: mostra tudo
  return out;
}
function bindAnalise(t) {
  document.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { t.pagina = b.dataset.pg; renderView(); });
  $('nova').onclick = () => novaAba();
  document.querySelectorAll('[data-abrir]').forEach(b => b.onclick = () => { t.pagina = 'arquivos'; t.filtro = 'TODOS'; t.sel = +b.dataset.abrir; t.secao = 'proposito'; renderView(); });
  document.querySelectorAll('[data-fl]').forEach(b => b.onclick = () => { t.filtro = b.dataset.fl; renderView(); });
  document.querySelectorAll('[data-sel]').forEach(b => b.onclick = () => { t.sel = +b.dataset.sel; t.secao = 'proposito'; t.erroGuia = ''; renderView(); });
  document.querySelectorAll('[data-sc]').forEach(b => b.onclick = () => { t.secao = b.dataset.sc; renderView(); });
  const a = t.dados.arquivos[t.sel];
  document.querySelectorAll('[data-rv]').forEach(c => c.onchange = () => {
    const s = new Set(revisao(t, a)); c.checked ? s.add(+c.dataset.rv) : s.delete(+c.dataset.rv);
    lsSet(reviewKey(t, a), JSON.stringify([...s])); renderView();
  });
  if ($('gerar')) $('gerar').onclick = async () => {
    t.gerando = true; t.erroGuia = ''; renderView();
    const alvo = a.arquivo, r = await post('/api/guia', {id: t.dados.id, arquivo: alvo}).catch(() => ({erro: 'Falha de comunicação com o servidor.'}));
    t.gerando = false;
    if (r.erro) t.erroGuia = r.erro; else { t.dados.guias[alvo] = r.guia; t.secao = 'proposito'; }
    renderView();
  };
  if ($('baixar')) $('baixar').onclick = async () => {
    const b = $('baixar'), antes = b.innerHTML;
    b.disabled = true; b.innerHTML = '<span class="spin"></span> Gerando PDF...';
    try { await baixarPdf(t, a); }
    catch (e) { aviso('Não consegui gerar o PDF: ' + e.message); }
    b.disabled = false; b.innerHTML = antes;
  };
}

/* ============ modal ============ */
function modalCalculo() {
  const ov = document.createElement('div'); ov.className = 'ov';
  ov.innerHTML = `<div class="modal"><h2>Como o risco é calculado</h2>
    <p>Cada arquivo recebe uma nota de 0 a 100 que diz o quanto o conhecimento sobre ele está em risco. Quanto maior, pior. A nota usa só dados do git: a IA não participa.</p>
    ${[['Concentração de autoria', 40, 'Uma só pessoa escreveu quase tudo.'], ['Autoria com pessoas inativas', 30, 'Quem escreveu não faz commit há mais de 1 ano.'], ['Complexidade aproximada', 20, 'Muitos desvios (if, for, while) tornam o código difícil de entender sozinho.'], ['Tamanho', 10, 'Mais linhas, mais coisa para entender.']]
      .map(([n, p, e]) => `<div style="margin:14px 0"><div class="barline" style="grid-template-columns:210px 1fr auto;padding:0"><span class="nm">${n}</span><div class="tr"><i style="width:${p * 2.4}%"></i></div><span class="vl" style="min-width:40px">${p}%</span></div><div style="font-size:13px;color:var(--mut);margin-top:3px">${e}</div></div>`).join('')}
    <p>Alto a partir de 60, médio a partir de 40. O <b>truck factor</b> é o número de pessoas que, se saíssem, deixariam mais da metade dos arquivos sem ninguém que os conheça bem.</p>
    <button class="btn pri" id="fm">Entendi</button></div>`;
  ov.onclick = e => { if (e.target === ov || e.target.id === 'fm') ov.remove(); };
  document.body.appendChild(ov);
}

/* ============ roteador da tela ============ */
function renderView(soProgresso) {
  const t = aba(), v = $('view');
  if (!t) return;
  if (soProgresso && t.tipo === 'rodando') {  // atualiza sem piscar
    v.innerHTML = viewProgresso(t); const lb = $('logbox'); if (lb) lb.scrollTop = lb.scrollHeight; return;
  }
  const rol = v.scrollTop;
  if (t.tipo === 'nova') { v.innerHTML = viewNova(t); bindNova(t); }
  else if (t.tipo === 'rodando') { v.innerHTML = viewProgresso(t); const lb = $('logbox'); if (lb) lb.scrollTop = lb.scrollHeight; }
  else if (t.tipo === 'erro') { v.innerHTML = viewErro(t); $('voltar').onclick = () => { t.tipo = 'nova'; t.titulo = 'Nova guia'; t.valor = t.repoIn; t.erro = ''; render(); }; }
  else { v.innerHTML = viewAnalise(t); bindAnalise(t); }
  v.scrollTop = t.tipo === 'analise' ? rol : 0;
}

/* ============ inicio ============ */
get('/api/config').then(c => { config = c; }).catch(() => {}).finally(() => novaAba());
