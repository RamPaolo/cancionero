/* Editor de la letra con sus acordes, tal como se ve en la hoja. Se toca una sílaba y abajo aparece lo que hay ahí: lo de la primera
   vuelta (sin paréntesis) y lo de la segunda, o un adorno (entre paréntesis), con uno o varios acordes en cada lado. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon } from './icons.jsx';
import { IconBtn, Btn, Sheet, MenuItem, Chip, Field } from './kit.jsx';
import { fixCollisions } from './SongSheet.jsx';
import { partes, une, leeLugar, escribeLugar, ponEn, corre, cambiaLetra, copiaAcordes, sueltosDe, sueltosA } from '../lib/editar.js';
import { inicios } from '../lib/silabas.js';
import { isChordTok } from '../lib/music.js';
import { notify } from '../state/store.js';

const RAIZ = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], TIPO = ['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2', 'dim', '6', '9', 'add9', 'aug'];
const PARTES = ['CORO 1', 'CORO 2', 'VERSO 1', 'VERSO 2', 'SECCIÓN 1', 'SECCIÓN 2', 'PUENTE', 'FINAL'];
let copiado = null;                                           // acordes copiados de un renglón, para pegarlos en otro con la misma melodía

/** un renglón de letra, cortado en sílabas; cada una se puede tocar */
function Renglon({ p, li, sel, onSel }) {
  const n = p.text.length, P = [...new Set([0, ...inicios(p.text), ...p.lug.map((c) => c.pos), n])].sort((a, b) => a - b), en = new Map(p.lug.map((c) => [c.pos, c.tok]));
  return (
    <div class="ln ln-ly ln-ch">
      {P.map((a, i) => {
        const t = p.text.slice(a, P[i + 1] != null ? P[i + 1] : n), tok = en.get(a), on = sel && sel.pos === a;
        return (
          <span class={'sg el-u' + (on ? ' on' : '') + (a === n ? ' fin' : '') + (t ? '' : ' sg-empty')} key={a} onClick={(e) => { e.stopPropagation(); onSel(li, a); }}>
            {tok && <b class="ch">{leeLugar(tok).map((g, k) => g.length > 0 && <span class={k ? 'c1' : 'c0'} key={k}>{k ? ' (' + g.join(' ') + ')' : g.join(' ')}</span>)}</b>}
            {t || (a === n ? '·' : '\u200b')}
          </span>
        );
      })}
    </div>
  );
}

/** src: el texto; onChange(nuevo); dia: acordes del tono; usados: los otros de la canción; tono: su nombre */
export function EditorLetra({ src, onChange, dia, usados, tono }) {
  const L = useMemo(() => String(src || '').split('\n'), [src]);
  const [sel, setSel] = useState(null);                       // {li, pos, g: afuera (0) o qué paréntesis, k: cuál se cambia (null: se agrega)}
  const [men, setMen] = useState(null), [txt, setTxt] = useState('');            // renglón con su menú abierto
  const [arma, setArma] = useState(false), [raiz, setRaiz] = useState('C'), [libre, setLibre] = useState('');
  const caja = useRef(null);
  useLayoutEffect(() => { fixCollisions(caja.current); });
  // que la sílaba elegida no quede tapada por lo de abajo
  useEffect(() => {
    const u = sel && caja.current && caja.current.querySelector('.el-u.on'), d = document.querySelector('.ed-dock'); if (!u || !d) return;
    const r = u.getBoundingClientRect(), b = d.getBoundingClientRect().top - 16; if (r.bottom > b) window.scrollBy({ top: r.bottom - b + 60, behavior: 'smooth' }); else if (r.top < 90) window.scrollBy({ top: r.top - 130, behavior: 'smooth' });
  }, [sel && sel.li, sel && sel.pos]);
  const ult = useRef(src); ult.current = String(src || '');               // lo último (dos cambios seguidos no se pisan)
  const cambia = (f) => { const M = ult.current.split('\n'); f(M); ult.current = M.join('\n'); onChange(ult.current); };
  const pon = (i, raw) => cambia((M) => { M[i] = raw; });

  /* ---------- un lugar ---------- */
  const p = sel && L[sel.li] != null ? partes(L[sel.li]) : null, tok = p ? (p.lug.find((c) => c.pos === sel.pos) || {}).tok || '' : '', G = leeLugar(tok);
  const abre = (li, pos) => {
    if (sel && sel.li === li && sel.pos === pos) { setSel(null); return; }
    const q = leeLugar((partes(L[li]).lug.find((c) => c.pos === pos) || {}).tok), g = q[0].length || q.length < 2 ? 0 : 1; setSel({ li, pos, g, k: q[g] && q[g].length ? q[g].length - 1 : null });
  };
  const escribe = (N, s2) => { pon(sel.li, ponEn(L[sel.li], sel.pos, escribeLugar(N))); setSel({ ...sel, ...s2 }); };
  const elige = (t) => { const N = G.map((x) => x.slice()); while (N.length <= sel.g) N.push([]); const k = sel.k != null && N[sel.g][sel.k] ? sel.k : N[sel.g].length; N[sel.g][k] = t; escribe(N, { g: Math.min(sel.g, leeLugar(escribeLugar(N)).length - 1), k }); };
  const saca = (g, k) => { const N = G.map((x) => x.slice()); N[g].splice(k, 1); escribe(N, { g, k: null }); };
  const mueve = (d) => { const [r, q] = corre(L[sel.li], sel.pos, d); if (q === sel.pos) return; pon(sel.li, r); setSel({ ...sel, pos: q }); };
  const cajas = [G[0], G[1] || [], ...(G[1] && G[1].length ? [G[2] || []] : [])], NOM = ['1.ª vuelta', '2.ª vuelta ( )', 'otra más ( )'];

  /* ---------- un renglón ---------- */
  const abreMenu = (li) => { setSel(null); const x = partes(L[li]); setTxt(x.tipo === 'acordes' ? sueltosDe(L[li]) : x.text); setMen(li); };
  const m = men != null && L[men] != null ? partes(L[men]) : null;
  const aplica = () => { if (m) { const r = m.tipo === 'acordes' ? sueltosA(txt) : m.tipo === 'letra' || m.tipo === 'blanco' ? cambiaLetra(L[men], txt.replace(/^[#>!]+\s*/, '')) : m.prefijo ? m.prefijo + txt : L[men]; if (r !== L[men]) pon(men, r); } setMen(null); };
  const hazTipo = (t) => { const x = txt.trim(); pon(men, t === 'letra' ? (m.tipo === 'letra' ? cambiaLetra(L[men], x) : x) : t === 'rotulo' ? '# ' + (x || 'CORO 1') : t === 'nota' ? '> ' + (x || '(DE NUEVO CORO 1)') : sueltosA(x || 'Intro: ')); };
  const agrega = (i, raw, abrir = true) => { cambia((M) => M.splice(i, 0, raw)); if (abrir) { const x = partes(raw); setTxt(x.tipo === 'acordes' ? sueltosDe(raw) : x.text); setMen(i); } };
  // estrofas (renglones seguidos con letra), para traer los acordes de una a otra
  const estrofas = useMemo(() => { const E = []; let c = null; L.forEach((raw, i) => { const t = partes(raw).tipo; if (t === 'letra') { if (!c) E.push(c = []); c.push(i); } else if (t !== 'acordes') c = null; }); return E; }, [L]);
  const mia = men != null ? estrofas.find((e) => e.includes(men)) : null, otras = mia ? estrofas.filter((e) => e !== mia && e.some((i) => partes(L[i]).lug.length)) : [];
  const trae = (de) => { cambia((M) => { mia.forEach((i, k) => { M[i] = copiaAcordes(L[de[Math.min(k, de.length - 1)]], L[i]); }); }); setMen(null); notify('Listo: revisa que cada acorde quedó en su sílaba', { kind: 'ok' }); };

  return (
    <div class="ed-letra" onClick={() => setSel(null)}>
      <div class="song-sheet mode-chords ed-hoja" ref={caja}>
        {L.map((raw, li) => {
          const x = partes(raw);
          return (
            <div class={'el-r t-' + x.tipo + (sel && sel.li === li ? ' sel' : '')} key={li}>
              {x.tipo === 'letra' ? <Renglon p={x} li={li} sel={sel && sel.li === li ? sel : null} onSel={abre} />
                : x.tipo === 'rotulo' ? <button type="button" class="blk-label guia" onClick={() => abreMenu(li)}><span>{x.text}</span></button>
                : x.tipo === 'cierre' ? <button type="button" class="blk-fin" aria-label="Aquí termina la parte" onClick={() => abreMenu(li)} />
                : x.tipo === 'nota' ? <button type="button" class="ln ln-note" onClick={() => abreMenu(li)}>{x.text}</button>
                : x.tipo === 'acordes' ? <button type="button" class="ln ln-in" onClick={() => abreMenu(li)}>{x.text === '' && !x.lug.length ? 'Acordes sin letra' : sueltosDe(raw)}</button>
                : <button type="button" class="el-vacio" aria-label="Espacio" onClick={() => abreMenu(li)} />}
              <button type="button" class="el-mas" aria-label="Cambiar este renglón" onClick={(e) => { e.stopPropagation(); abreMenu(li); }}><Icon name="more" size={18} /></button>
            </div>
          );
        })}
      </div>
      <div class="row gap wrap mt" onClick={(e) => e.stopPropagation()}>
        <Btn kind="soft" size="sm" icon="plus" onClick={() => agrega(L.length === 1 && !L[0].trim() ? 0 : L.length, '')}>Renglón</Btn>
        <Btn kind="soft" size="sm" icon="plus" onClick={() => cambia((M) => { if (M[M.length - 1].trim()) M.push(''); M.push('# CORO 1', ''); })}>Coro o parte</Btn>
        <Btn kind="soft" size="sm" icon="plus" onClick={() => agrega(L.length, '! Intro: ')}>Acordes sin letra</Btn>
      </div>

      {p && (
        <div class="ed-dock" onClick={(e) => e.stopPropagation()} role="region" aria-label="Acordes de esta sílaba">
          <div class="ed-lug">
            <IconBtn icon="back" label="Correr a la izquierda" onClick={() => mueve(-1)} disabled={!tok || sel.pos <= 0} />
            <div class="ed-cajas">
              {cajas.map((g, k) => (
                <div class={'ed-caja' + (k ? ' par' : '') + (sel.g === k ? ' on' : '')} key={k} onClick={() => setSel({ ...sel, g: k, k: g.length ? g.length - 1 : null })}>
                  <small>{NOM[k]}</small>
                  <div>
                    {g.map((t, j) => <button type="button" class={'ed-ac' + (sel.g === k && sel.k === j ? ' on' : '')} key={j} onClick={(e) => { e.stopPropagation(); setSel({ ...sel, g: k, k: j }); }}>{t}<i role="button" aria-label={'Quitar ' + t} onClick={(e) => { e.stopPropagation(); saca(k, j); }}>×</i></button>)}
                    <button type="button" class={'ed-mas' + (sel.g === k && sel.k == null ? ' on' : '')} aria-label="Agregar otro acorde aquí" onClick={(e) => { e.stopPropagation(); setSel({ ...sel, g: k, k: null }); }}>+</button>
                  </div>
                </div>
              ))}
            </div>
            <IconBtn icon="next" label="Correr a la derecha" onClick={() => mueve(1)} disabled={!tok || sel.pos >= p.text.length} />
            <IconBtn icon="check" label="Listo" class="ed-ok" onClick={() => setSel(null)} />
          </div>
          <div class="ed-pal">
            {dia.map((t) => <button type="button" key={t} class={(G[sel.g] || [])[sel.k] === t ? 'on' : ''} onClick={() => elige(t)}>{t}</button>)}
            {usados.map((t) => <button type="button" key={'u' + t} class={'otro' + ((G[sel.g] || [])[sel.k] === t ? ' on' : '')} onClick={() => elige(t)}>{t}</button>)}
            <button type="button" class="arma" onClick={() => setArma(true)}>Otro…</button>
          </div>
        </div>
      )}

      <Sheet open={arma} onClose={() => setArma(false)} title="Otro acorde">
        <div class="palette mb">{RAIZ.map((r) => <button type="button" key={r} class={raiz === r ? 'on' : ''} onClick={() => setRaiz(r)}>{r}</button>)}</div>
        <div class="palette mb">{TIPO.map((t) => <button type="button" key={t} onClick={() => { elige(raiz + t); setArma(false); }}>{raiz + t}</button>)}</div>
        <div class="row gap">
          <input class="input grow" value={libre} onInput={(e) => setLibre(e.currentTarget.value)} placeholder="Escríbelo: F#m7, D/F#, A#…" aria-label="Escribir el acorde" />
          <Btn kind="primary" disabled={!isChordTok(libre.trim())} onClick={() => { elige(libre.trim()); setLibre(''); setArma(false); }}>Poner</Btn>
        </div>
        <p class="muted small mt">Tono de la canción: {tono}. Para un acorde con otro bajo, escribe la barra: <b>D/F#</b>.</p>
      </Sheet>

      <Sheet open={men != null && !!m} onClose={aplica} title={m && m.tipo === 'rotulo' ? 'Nombre de la parte' : m && m.tipo === 'nota' ? 'Indicación' : m && m.tipo === 'acordes' ? 'Acordes sin letra' : m && m.tipo === 'cierre' ? 'Fin de la parte' : 'Este renglón'}>
        {m && <>
          {m.tipo !== 'cierre' && <Field label={m.tipo === 'acordes' ? 'Escríbelos seguidos (Intro: Dm C Bb)' : m.tipo === 'rotulo' ? 'Coro, verso, sección…' : m.tipo === 'nota' ? 'Para quien canta o toca' : 'Letra (los acordes se quedan en su sílaba)'}>
            <input value={txt} onInput={(e) => setTxt(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); aplica(); } }} />
          </Field>}
          {m.tipo === 'rotulo' && <div class="chips-wrap mb">{PARTES.map((x) => <Chip key={x} active={txt === x} onClick={() => setTxt(x)}>{x}</Chip>)}</div>}
          <div class="chips-wrap mb">
            {[['letra', 'Letra'], ['rotulo', 'Nombre de parte'], ['nota', 'Indicación'], ['acordes', 'Acordes sin letra']].map(([v, n]) => <Chip key={v} active={m.tipo === v || (v === 'letra' && m.tipo === 'blanco')} onClick={() => hazTipo(v)}>{n}</Chip>)}
          </div>
          <div class="row gap wrap mb">
            <Btn kind="primary" icon="check" onClick={aplica}>Listo</Btn>
            <Btn kind="soft" icon="plus" onClick={() => { const i = men; aplica(); agrega(i + 1, ''); }}>Otro abajo</Btn>
            <Btn kind="ghost" icon="copy" onClick={() => { cambia((M) => M.splice(men + 1, 0, M[men])); setMen(null); }}>Duplicar</Btn>
            <Btn kind="danger" icon="trash" onClick={() => { cambia((M) => { M.splice(men, 1); if (!M.length) M.push(''); }); setMen(null); }}>Borrar</Btn>
          </div>
          {m.tipo === 'letra' && <>
            {m.lug.length > 0 && <MenuItem icon="copy" title="Copiar sus acordes" hint="Para pegarlos en otro renglón con la misma melodía" onClick={() => { copiado = L[men]; setMen(null); notify('Acordes copiados: ábrelo en el otro renglón y toca «Pegar los acordes»', { ms: 4500 }); }} />}
            {copiado && <MenuItem icon="download" title="Pegar los acordes" hint={'De «' + partes(copiado).text.trim().slice(0, 34) + '…»'} onClick={() => { pon(men, copiaAcordes(copiado, L[men])); setMen(null); }} />}
            {otras.slice(0, 5).map((e) => <MenuItem key={e[0]} icon="music" title="Toda esta estrofa, con los acordes de:" hint={'«' + partes(L[e[0]]).text.trim().slice(0, 44) + '»'} onClick={() => trae(e)} />)}
            <MenuItem icon="minus" title="Aquí termina el coro o la parte" hint="Pone la rayita de puntos que la cierra" onClick={() => { cambia((M) => M.splice(men + 1, 0, '#')); setMen(null); }} />
          </>}
        </>}
      </Sheet>
    </div>
  );
}
