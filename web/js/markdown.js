/*
 * Conversor de Markdown para HTML (títulos, listas, tabelas, código).
 * A resposta da IA passa por aqui para aparecer formatada, sem símbolos.
 */

/* ============ markdown: converte de verdade (titulos, listas, tabelas, codigo) ============ */
function inl(s) {
  const cods = [];  // protege o codigo para o negrito poder envolver trechos com crases
  s = s.replace(/`([^`]+)`/g, (_, c) => { cods.push(c); return '\u0000' + (cods.length - 1) + '\u0000'; });
  s = E(s).replace(/\\([|*_`~#>\-])/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(>])\*([^*\s][^*]*?)\*(?=[\s).,;:!?<]|$)/g, '$1<em>$2</em>')
    .replace(/\*\*/g, '')  // sobra de negrito mal fechado: nunca mostrar asteriscos
    .replace(/\(hip[oó]tese\)/gi, '<span class="hip">hipótese</span>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => '<code>' + E(cods[i]) + '</code>');
}
function normalizar(s) {  // tira linhas em branco no meio de tabelas
  const a = s.replace(/\r/g, '').split('\n'), o = [];
  for (let i = 0; i < a.length; i++) {
    if (!a[i].trim()) {
      const p = o.length ? o[o.length - 1] : ''; let j = i + 1;
      while (j < a.length && !a[j].trim()) j++;
      if (/^\s*\|/.test(p) && j < a.length && /^\s*\|/.test(a[j])) continue;
    }
    o.push(a[i]);
  }
  return o.join('\n');
}
const celulas = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(c => c.trim());
const LI = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
function lista(items) {
  let pos = 0;
  function nivel(ind) {
    const ord = items[pos].ord, tag = ord ? 'ol' : 'ul'; let h = `<${tag}>`;
    while (pos < items.length && items[pos].ind >= ind) {
      if (items[pos].ind > ind) { h += '<li>' + nivel(items[pos].ind) + '</li>'; continue; }
      h += '<li>' + inl(items[pos].txt); pos++;
      if (pos < items.length && items[pos].ind > ind) h += nivel(items[pos].ind);
      h += '</li>';
    }
    return h + `</${tag}>`;
  }
  let h = ''; while (pos < items.length) h += nivel(items[pos].ind); return h;
}
function md(src) {
  const L = normalizar(src || '').split('\n'), out = []; let i = 0;
  const SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
  while (i < L.length) {
    const l = L[i]; let m;
    if (!l.trim()) { i++; continue; }
    if (/^\s*```/.test(l)) {
      const buf = []; i++;
      while (i < L.length && !/^\s*```/.test(L[i])) buf.push(L[i++]);
      i++; out.push('<pre><code>' + E(buf.join('\n')) + '</code></pre>'); continue;
    }
    if ((m = l.match(/^#{1,6}\s+(.*)/))) { out.push('<h4>' + inl(m[1]) + '</h4>'); i++; continue; }
    if (/^\s*([-*_])\1{2,}\s*$/.test(l)) { i++; continue; }
    if (/^\s*\|/.test(l) && i + 1 < L.length && SEP.test(L[i + 1]) && /-/.test(L[i + 1])) {
      const cab = celulas(l); i += 2; const linhas = [];
      while (i < L.length && /^\s*\|/.test(L[i])) linhas.push(celulas(L[i++]));
      out.push('<div class="tbl"><table><thead><tr>' + cab.map(c => '<th>' + inl(c) + '</th>').join('') + '</tr></thead><tbody>' +
        linhas.map(r => '<tr>' + cab.map((_, k) => '<td>' + inl(r[k] || '') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>');
      continue;
    }
    if (/^\s*>/.test(l)) {
      const buf = [];
      while (i < L.length && /^\s*>/.test(L[i])) buf.push(L[i++].replace(/^\s*>\s?/, ''));
      out.push('<blockquote>' + inl(buf.join(' ')) + '</blockquote>'); continue;
    }
    if (LI.test(l)) {
      const items = [];
      while (i < L.length) {
        const mm = L[i].match(LI);
        if (mm) {
          const ind = mm[1].replace(/\t/g, '    ').length, ord = /\d/.test(mm[2]);
          if (items.length && ind === items[0].ind && ord !== items[0].ord) break;  // troca de tipo de lista
          items.push({ind, ord, txt: mm[3]}); i++; continue;
        }
        if (!L[i].trim()) { let j = i + 1; while (j < L.length && !L[j].trim()) j++; if (j < L.length && LI.test(L[j])) { i = j; continue; } break; }
        if (/^\s+\S/.test(L[i]) && items.length && !/^\s*(```|\||>|#)/.test(L[i])) { items[items.length - 1].txt += ' ' + L[i].trim(); i++; continue; }
        break;
      }
      out.push(lista(items)); continue;
    }
    const buf = [l.trim()]; i++;
    while (i < L.length && L[i].trim() && !/^\s*(```|#{1,6}\s|>|\||[-*+]\s|\d+[.)]\s)/.test(L[i])) buf.push(L[i++].trim());
    out.push('<p>' + inl(buf.join(' ')) + '</p>');
  }
  return out.join('\n');
}
