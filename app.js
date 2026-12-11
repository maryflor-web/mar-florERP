"use strict";
/* ===== Maryflor · lógica de la app =====
   Los datos se guardan en localStorage (clave "maryflor_v2", la misma de la versión anterior). */

// ---------- Estado ----------
const KEY = "maryflor_v2", HK = "maryflor_hist";
const fresh = () => ({ clientes: [], productos: [], ventas: [], paquetes: [], movs: [], panderos: [], pedidos: [] });
let S = fresh();
try { S = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { S = fresh(); }
let hist = [];
try { hist = JSON.parse(localStorage.getItem(HK) || "[]"); if (!Array.isArray(hist)) hist = []; } catch { hist = []; }
let tab = "inicio", rango = 30, pf = "activos", pre = null, lab = "", avisado = false;
const pv = {}; // semana que se está mirando en cada pandero (solo pantalla, no se guarda)

// Asegura que los datos antiguos tengan todos los campos nuevos
function migrar() {
  Object.keys(fresh()).forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
  S.panderos.forEach(p => {
    p.parts = Array.isArray(p.parts) ? p.parts : [];
    p.ganadores = Array.isArray(p.ganadores) ? p.ganadores : [];
    p.pagos = p.pagos && typeof p.pagos === "object" ? p.pagos : {};
    p.cuota = +p.cuota || 0;
    p.semana = Math.min(Math.max(+p.semana || p.ganadores.length || 1, 1), Math.max(p.parts.length, 1));
  });
  S.pedidos.forEach(p => { p.abonos = Array.isArray(p.abonos) ? p.abonos : []; p.estado = p.estado || "anotado"; });
}
migrar();

// ---------- Utilidades ----------
const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const iso = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const hoy = () => iso(new Date());
const dias = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const fd = d => d ? d.split("-").reverse().join("/") : "";
const m = n => "S/ " + (+n || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
const lista = s => [...new Set(String(s || "").split(",").map(x => x.trim()).filter(Boolean))];
const canon = (arr, n) => arr.find(x => x.toLowerCase() === n.toLowerCase());
const wa = t => { t = t.replace(/\D/g, ""); return t.length === 9 ? "51" + t : t; };
const telDe = n => (S.clientes.find(c => c.nombre.toLowerCase() === n.toLowerCase()) || {}).tel || "";
const waLink = (n, txt) => { const t = telDe(n); return t ? `https://wa.me/${wa(t)}?text=${encodeURIComponent(txt)}` : ""; };

// Ventas
const pag = v => sum(v.abonos, a => a.m), saldo = v => Math.max(0, v.total - pag(v));
const util = v => v.cant * (v.precio - v.costo) + (v.recargo || 0);
const TIPO = { contado: "Contado", credito: "Crédito", pandero: "Pandero", sorteo: "Sorteo" };
const MOV = { compra: "Compra de mercadería", gasto: "Gasto", prestamo: "Préstamo recibido", pagoPrest: "Pago de préstamo", socios: "Pago a socios", ingreso: "Otro ingreso", ajuste: "Ajuste de caja" };

// Pedidos de clientes
const PED = { anotado: "Anotado", pedido: "Pedido hecho", llego: "Llegó", entregado: "Entregado" };
const TAGE = { anotado: "", pedido: "info", llego: "ok", entregado: "ok" };
const SIG = { anotado: ["pedido", "Marcar pedido hecho"], pedido: ["llego", "Marcar llegó"], llego: ["entregado", "Entregar"] };
const ptotal = p => p.cant * p.precio, ppag = p => sum(p.abonos, a => a.m), psaldo = p => Math.max(0, ptotal(p) - ppag(p));

// Pandero
const vw = p => Math.min(Math.max(pv[p.id] ?? p.semana, 1), Math.max(p.parts.length, 1));
const nPag = (p, w) => (p.pagos[w] || []).filter(x => p.parts.includes(x));
const renPandero = (p, de, a) => {
  p.parts = p.parts.map(x => x === de ? a : x);
  p.ganadores = p.ganadores.map(x => x === de ? a : x);
  Object.keys(p.pagos).forEach(k => { p.pagos[k] = p.pagos[k].map(x => x === de ? a : x); });
};

const LBL = { venta: "Venta registrada", paquete: "Paquete creado", item: "Producto agregado al paquete", stock: "Producto agregado al stock", cli: "Cliente guardado",
  mov: "Movimiento guardado", ajuste: "Caja ajustada", pandero: "Pandero creado", abono: "Abono registrado", llego: "Paquete marcado como llegado",
  delitem: "Producto quitado del paquete", sortear: "Sorteo realizado", borrarTodo: "Todos los datos borrados", pedido: "Pedido anotado", pabono: "Abono de pedido registrado",
  pedirTodo: "Pedidos marcados como hechos", avanzar: "Semana avanzada", quitarGan: "Ganador quitado", pganador: "Ganador asignado" };

// ---------- Guardado e historial ----------
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { if (!avisado) { avisado = true; toast("Aquí no se pueden guardar datos: se perderán al cerrar. Abre el archivo directamente en tu navegador."); } } };
const histSave = () => { for (let n = hist.length; ; n = n >> 1) { try { localStorage.setItem(HK, JSON.stringify(hist.slice(hist.length - n))); return; } catch { if (!n) return; } } };
const save = () => {
  let nuevo = false; const l = lab || "Cambio";
  if (pre !== null && JSON.stringify(S) !== pre) { hist.push({ t: Date.now(), label: l, snap: pre }); if (hist.length > 25) hist.shift(); histSave(); nuevo = true; }
  pre = null; lab = ""; persist(); render(); if (nuevo) toast(l + " ", true);
};
const restore = i => {
  const x = hist[i]; if (!x) return;
  S = { ...fresh(), ...JSON.parse(x.snap) }; migrar(); hist.splice(i); histSave(); pre = null; persist(); render(); toast("Deshecho: " + x.label);
};
const toast = (t, u) => {
  document.querySelectorAll(".toast").forEach(x => x.remove());
  const d = document.createElement("div"); d.className = "toast"; d.textContent = t;
  if (u) { const b = document.createElement("button"); b.dataset.a = "undo"; b.textContent = "Deshacer"; d.appendChild(b); }
  document.body.appendChild(d); setTimeout(() => d.remove(), 6000);
};

// ---------- Ventanas de diálogo ----------
const dlg = (msg, input) => new Promise(res => {
  const o = document.createElement("div"); o.className = "ov";
  o.innerHTML = `<div class="md" role="dialog" aria-modal="true"><p>${msg}</p>${input ? '<input type="number" min="0" step="0.01" id="mi">' : ""}<div class="actions"><button class="o" data-k="0">Cancelar</button><button data-k="1">Aceptar</button></div></div>`;
  document.body.appendChild(o);
  const i = o.querySelector("#mi"); (i || o.querySelector('[data-k="1"]')).focus();
  const fin_ = v => { o.remove(); res(v); };
  o.onclick = e => { const k = e.target.dataset.k; if (k === "1") fin_(input ? i.value : true); else if (k === "0" || e.target === o) fin_(null); };
  o.onkeydown = e => { if (e.key === "Enter") o.querySelector('[data-k="1"]').click(); if (e.key === "Escape") fin_(null); };
});

const EF = {
  productos: [["nombre", "Producto", "text"], ["marca", "Marca", "text"], ["stock", "En stock", "number"], ["costo", "Costo unit. (S/)", "number"], ["precio", "Precio venta (S/)", "number"]],
  clientes: [["nombre", "Nombre", "text"], ["tel", "Teléfono (WhatsApp)", "tel"]],
  ventas: [["cliente", "Cliente", "text"], ["producto", "Producto", "text"], ["cant", "Cantidad", "number"], ["precio", "Precio unit. (S/)", "number"], ["costo", "Costo unit. (S/)", "number"], ["recargo", "Recargo (S/)", "number"], ["fecha", "Fecha", "date"], ["vence", "Plazo para pagar", "date"]],
  movs: [["concepto", "Concepto", "text"], ["monto", "Monto (S/)", "number"], ["fecha", "Fecha", "date"]],
  paquetes: [["nombre", "Nombre", "text"], ["fecha", "Llegada estimada", "date"]],
  pedidos: [["cliente", "Cliente", "text"], ["producto", "Producto", "text"], ["cant", "Cantidad", "number"], ["precio", "Precio unit. (S/)", "number"], ["costo", "Costo unit. (S/)", "number"], ["origen", "Catálogo / origen", "text"], ["campana", "Campaña o detalle", "text"], ["nota", "Nota", "text"], ["fecha", "Fecha", "date"]],
  panderos: [["nombre", "Nombre", "text"], ["cuota", "Cuota semanal (S/)", "number"], ["semana", "Semana actual", "number"], ["parts", "Participantes (separados por coma)", "text"]]
};
const ENTEROS = ["stock", "cant", "semana"];
const fdlg = (tit, F, v) => new Promise(res => {
  const o = document.createElement("div"); o.className = "ov";
  o.innerHTML = `<div class="md" role="dialog" aria-modal="true"><p>${esc(tit)}</p><form>${F.map(([k, l, t], i) => `<label>${l}<input name="${k}" type="${t}"${t === "number" ? ' min="0" step="' + (ENTEROS.includes(k) ? 1 : .01) + '"' : ""}${i === 0 ? " required" : ""} value="${esc(v[k] ?? "")}"></label>`).join("")}<div class="actions" style="grid-column:1/-1"><button type="button" class="o" data-k="0">Cancelar</button><button>Guardar</button></div></form></div>`;
  document.body.appendChild(o); o.querySelector("input").focus();
  o.onclick = e => { if (e.target === o || e.target.dataset.k === "0") { o.remove(); res(null); } };
  o.querySelector("form").onsubmit = e => { e.preventDefault(); const r = Object.fromEntries(new FormData(e.target)); o.remove(); res(r); };
  o.onkeydown = e => { if (e.key === "Escape") { o.remove(); res(null); } };
});

// ---------- Datos: operaciones comunes ----------
const mov = (tipo, concepto, monto, cat) => S.movs.push({ id: uid(), fecha: hoy(), tipo, concepto, monto: +monto || 0, cat: cat || "" });
const cliente = n => { n = n.trim(); let c = S.clientes.find(x => x.nombre.toLowerCase() === n.toLowerCase()); if (!c) S.clientes.push(c = { id: uid(), nombre: n, tel: "" }); return c; };
const upsert = (n, marca, costo, precio, c) => {
  const p = S.productos.find(x => x.nombre.toLowerCase() === n.toLowerCase());
  if (p) { p.stock += c; p.costo = costo; if (precio) p.precio = precio; } else S.productos.push({ id: uid(), nombre: n, marca, costo, precio, stock: c });
};
const renombrarCliente = (de, a) => {
  S.ventas.forEach(v => { if (v.cliente === de) v.cliente = a; });
  S.pedidos.forEach(v => { if (v.cliente === de) v.cliente = a; });
  S.paquetes.forEach(k => k.items.forEach(i => { if (i.para === de) i.para = a; }));
  S.panderos.forEach(p => { if (p.parts.includes(de)) renPandero(p, de, a); });
};
const deudores = () => {
  const g = {};
  S.ventas.filter(v => saldo(v) > 0).forEach(v => (g[v.cliente] = g[v.cliente] || { n: v.cliente, vs: [] }).vs.push(v));
  return Object.values(g).map(d => ({ ...d, tot: sum(d.vs, saldo), venc: d.vs.some(v => v.vence && v.vence < hoy()) })).sort((a, b) => b.tot - a.tot);
};
const fin = () => {
  const mv = k => sum(S.movs.filter(x => x.tipo === k), x => x.monto), otros = mv("ingreso"), gastos = mv("gasto");
  return { caja: sum(S.ventas, pag) + mv("prestamo") + otros - gastos - mv("pagoPrest") - mv("socios") - mv("compra") + mv("ajuste"), neta: sum(S.ventas, util) + otros - gastos, deuda: mv("prestamo") - mv("pagoPrest") };
};
// Un pedido entregado pasa a ser una venta (con sus abonos); si falta pagar, aparece en Cobros
const entregar = p => {
  const v = { id: uid(), fecha: hoy(), cliente: p.cliente, producto: p.producto, cant: p.cant, precio: p.precio, costo: p.costo, recargo: 0, total: ptotal(p),
    tipo: psaldo(p) > 0 ? "credito" : "contado", vence: "", abonos: p.abonos.map(a => ({ ...a })) };
  S.ventas.push(v); p.estado = "entregado"; p.entregado = hoy(); p.ventaId = v.id;
};
const aplicarPandero = (p, r) => {
  const viejos = [...p.parts], nuevos = lista(r.parts);
  p.nombre = r.nombre.trim() || p.nombre; p.cuota = +r.cuota || 0;
  if (nuevos.length) {
    if (nuevos.length === viejos.length) viejos.forEach((v, i) => { if (v !== nuevos[i] && !nuevos.includes(v) && !viejos.includes(nuevos[i])) renPandero(p, v, nuevos[i]); });
    p.parts = nuevos; nuevos.forEach(cliente);
  }
  p.semana = Math.min(Math.max(Math.round(+r.semana) || 1, 1), Math.max(p.parts.length, 1));
};

// ---------- Componentes de pantalla ----------
const del = (c, id) => `<button class="x" data-a="del" data-c="${c}" data-id="${id}" aria-label="Eliminar">✕</button>`;
const ed = (c, id) => `<button class="x" data-a="edit" data-c="${c}" data-id="${id}" aria-label="Editar">✎</button>`;
const kpi = (l, n, s, e = "") => `<div class="kpi"><span class="l">${l}</span><b class="n">${n}</b><span class="s">${s}${e}</span></div>`;
const bars = d => {
  const W = 600, H = 150, mx = Math.max(...d.map(x => x.v), 1), bw = W / d.length, k = Math.ceil(d.length / 8);
  return `<svg class="ch" viewBox="0 0 ${W} ${H + 22}" role="img">${d.map((x, i) => {
    const h = Math.max(x.v / mx * H, x.v ? 3 : 1);
    return `<g><title>${x.t}: ${m(x.v)}</title><rect x="${i * bw + bw * .15}" y="${H - h}" width="${bw * .7}" height="${h}" rx="3" fill="${i === d.length - 1 ? "#c4a06a" : "#16213a"}" opacity="${x.v ? 1 : .15}"/>${i % k === 0 || i === d.length - 1 ? `<text x="${i * bw + bw / 2}" y="${H + 16}" text-anchor="middle" font-size="11" fill="#6b7385">${x.l}</text>` : ""}</g>`;
  }).join("")}</svg>`;
};

function panderoCard(p) {
  const N = p.parts.length, w = vw(p), pozo = p.cuota * N, ok = nPag(p, w), falt = p.parts.filter(x => !ok.includes(x)), gan = p.ganadores[w - 1];
  const libres = p.parts.filter(x => !p.ganadores.includes(x)), actual = w === p.semana, hecho = p.ganadores.length >= p.semana;
  const msg = x => `Hola ${x}, te recordamos tu cuota de ${m(p.cuota)} del pandero "${p.nombre}" (semana ${w}). ¡Gracias!`;
  let accion = "";
  if (actual) {
    if (!hecho) {
      accion = libres.length
        ? `<div class="actions"><button data-a="sortear" data-id="${p.id}">Sortear ganador de la semana ${w}</button></div>
           <form data-f="pganador" style="margin-top:10px"><input type="hidden" name="pid" value="${p.id}"><label>O elegirlo manualmente<select name="quien">${libres.map(x => `<option>${esc(x)}</option>`).join("")}</select></label><button class="o">Asignar ganador</button></form>`
        : '<p class="s2">Todos ya ganaron.</p>';
    } else {
      accion = p.semana < N
        ? `<div class="actions"><button data-a="avanzar" data-id="${p.id}">Pasar a la semana ${p.semana + 1}</button></div>`
        : '<p class="s2"><i class="tag ok" style="margin:0">Pandero terminado</i></p>';
    }
  }
  return `<div class="card">
    <div class="row"><div><h2 style="margin:0">${esc(p.nombre)}</h2><small>${N} personas · cuota ${m(p.cuota)} semanal · pozo ${m(pozo)}</small></div>${ed("panderos", p.id)}${del("panderos", p.id)}</div>
    <div class="wk">
      <button class="o sm" data-wk="-1" data-id="${p.id}"${w <= 1 ? " disabled" : ""} aria-label="Semana anterior">‹</button>
      <b>Semana ${w} de ${N}</b>
      <button class="o sm" data-wk="1" data-id="${p.id}"${w >= N ? " disabled" : ""} aria-label="Semana siguiente">›</button>
      ${actual ? '<i class="tag ok">semana actual</i>' : `<button class="o sm" data-wset="${p.semana}" data-id="${p.id}">Ir a la actual (${p.semana})</button>`}
    </div>
    <p style="margin:6px 0">${gan ? `Ganador/a de esta semana: <b>${esc(gan)}</b>` : '<span class="empty">Esta semana aún no tiene ganador/a.</span>'}</p>
    <div class="hb"><div class="row" style="padding:0 0 4px;border:0"><span>Cobrado esta semana</span><b>${m(ok.length * p.cuota)} de ${m(pozo)}</b></div><div><i style="width:${N ? ok.length / N * 100 : 0}%"></i></div></div>
    <p class="s2" style="margin-top:0">Toca un nombre para marcar que ya pagó su cuota:</p>
    <div class="chips">${p.parts.map(x => `<button class="chip${x === gan ? " gan" : ""}" aria-pressed="${ok.includes(x)}" data-a="ppago" data-id="${p.id}" data-n="${esc(x)}" data-s="${w}">${ok.includes(x) ? "✓" : "○"} ${esc(x)}${x === gan ? " ★" : ""}</button>`).join("")}</div>
    ${falt.length
      ? `<p class="s2">Faltan pagar (${falt.length}):</p>` + falt.map(x => { const l = waLink(x, msg(x)); return `<div class="row"><div>${esc(x)}</div>${l ? `<a class="btn sm" target="_blank" rel="noopener" href="${l}">Recordar por WhatsApp</a>` : "<small>sin teléfono en Clientes</small>"}</div>`; }).join("")
      : '<p class="s2">✓ Todos pagaron esta semana.</p>'}
    ${accion}
    <p class="s2">Ya ganaron: ${p.ganadores.map((g, i) => `${i + 1}. ${esc(g)}`).join(" · ") || "nadie todavía"}</p>
    <p class="s2">Faltan por ganar: ${esc(libres.join(", ")) || "nadie, ¡terminó!"}</p>
    ${p.ganadores.length ? `<div class="actions"><button class="o sm" data-a="quitarGan" data-id="${p.id}">Quitar último ganador</button></div>` : ""}
  </div>`;
}

// ---------- Pantallas ----------
const V = {
  inicio() {
    const R = rango, d = deudores(), f = fin(), hS = hoy(), a = dias(R - 1), pa = dias(2 * R - 1), pb = dias(R);
    const vp = (x, y) => S.ventas.filter(v => v.fecha >= x && v.fecha <= y), cp = (x, y) => S.movs.filter(v => v.tipo === "compra" && v.fecha >= x && v.fecha <= y);
    const V1 = vp(a, hS), V0 = vp(pa, pb), C1 = cp(a, hS), C0 = cp(pa, pb);
    const t1 = sum(V1, x => x.total), t0 = sum(V0, x => x.total), u1 = sum(V1, util), u0 = sum(V0, util), i1 = sum(C1, x => x.monto), i0 = sum(C0, x => x.monto);
    const dl = (x, y, n) => y ? `<i class="tag ${n ? "" : x >= y ? "ok" : "bad"}">${x >= y ? "▲" : "▼"} ${Math.abs((x - y) / y * 100).toFixed(0)}%</i>` : "";
    const dia = Array.from({ length: R }, (_, k) => { const x = dias(R - 1 - k); return { v: sum(S.ventas.filter(v => v.fecha === x), v => v.total), l: fd(x).slice(0, 5), t: fd(x) }; });
    const lu = new Date(); lu.setDate(lu.getDate() - (lu.getDay() + 6) % 7);
    const sem = Array.from({ length: 8 }, (_, k) => {
      const s = new Date(lu); s.setDate(s.getDate() - 7 * (7 - k)); const e = new Date(s); e.setDate(e.getDate() + 6); const x = iso(s), y = iso(e);
      return { v: sum(S.ventas.filter(v => v.fecha >= x && v.fecha <= y), v => v.total), l: fd(x).slice(0, 5), t: "Semana del " + fd(x) + " al " + fd(y) };
    });
    const cat = {}; C1.forEach(x => cat[x.cat || "Otros"] = (cat[x.cat || "Otros"] || 0) + x.monto);
    const cats = Object.entries(cat).sort((p, q) => q[1] - p[1]), top = [...C1].sort((p, q) => q.monto - p.monto).slice(0, 4);
    const cam = S.paquetes.filter(p => p.estado === "camino").sort((p, q) => (p.fecha || "9").localeCompare(q.fecha || "9"));
    const eta = p => {
      if (!p.fecha) return '<i class="tag">sin fecha</i>';
      const n = Math.round((new Date(p.fecha) - new Date(hS)) / 864e5);
      return n < 0 ? `<i class="tag bad">atrasado ${-n} d</i>` : `<i class="tag ${n <= 3 ? "ok" : ""}">${n === 0 ? "llega hoy" : n === 1 ? "mañana" : "en " + n + " días"}</i>`;
    };
    const pe = S.pedidos.filter(p => p.estado !== "entregado"), cn = e => pe.filter(p => p.estado === e).length;
    return `
    <div class="kpis">
      ${kpi("Ventas · " + R + " días", m(t1), "Hoy " + m(sum(S.ventas.filter(x => x.fecha === hS), x => x.total)) + " ", dl(t1, t0))}
      ${kpi("Utilidad", m(u1), "Para cada uno " + m(u1 / 2) + " ", dl(u1, u0))}
      ${kpi("Invertido", m(i1), C1.length + " compra(s) ", dl(i1, i0, 1))}
      ${kpi("Por cobrar", m(sum(d, x => x.tot)), d.length + " cliente(s)")}
      ${kpi("Dinero en caja", m(f.caja), "Deuda préstamos " + m(f.deuda))}
    </div>
    <div class="g2"><div class="card"><h2>Ventas por día</h2>${bars(dia)}</div><div class="card"><h2>Ventas por semana</h2>${bars(sem)}<p class="s2">Esta semana: <b>${m(sem[7].v)}</b> · semana pasada: <b>${m(sem[6].v)}</b></p></div></div>
    <div class="g2"><div class="card"><h2>En qué invertimos</h2>${cats.length ? cats.map(([k, v]) => `<div class="hb"><div class="row" style="padding:0 0 4px;border:0"><span>${esc(k)}</span><b>${m(v)} <span style="color:var(--mut);font-weight:600">${(v / i1 * 100).toFixed(0)}%</span></b></div><div><i style="width:${v / cats[0][1] * 100}%"></i></div></div>`).join("") + '<p class="s2">Mayores compras</p>' + top.map(x => `<div class="row"><div>${esc(x.concepto.replace("Compra: ", ""))}<small>${fd(x.fecha)}</small></div><b>${m(x.monto)}</b></div>`).join("") : '<p class="empty">Sin compras en este período.</p>'}</div>
    <div class="card"><h2>Próximos paquetes</h2>${cam.length ? cam.map(p => `<div class="row"><div>${esc(p.nombre)}<i class="tag">${esc(p.origen)}</i><small>${p.items.length} producto(s) · ${m(sum(p.items, i => i.cant * i.costo))}${p.items.some(i => i.para) ? " · con pedidos de clientes" : ""}</small></div>${eta(p)}</div>`).join("") + '<div class="actions"><button class="o" data-t="paquetes">Ver paquetes</button></div>' : '<p class="empty">No hay paquetes pendientes.</p>'}</div></div>
    <div class="g2"><div class="card"><h2>Pedidos de clientes</h2>${pe.length
      ? `<div class="row"><span>Por pedir al catálogo</span><b>${cn("anotado")}</b></div><div class="row"><span>Pedidos hechos, esperando</span><b>${cn("pedido")}</b></div><div class="row"><span>Listos para entregar</span><b>${cn("llego")}</b></div><div class="row"><span>Falta cobrar de pedidos</span><b>${m(sum(pe, psaldo))}</b></div><div class="actions"><button class="o" data-t="pedidos">Ver pedidos</button></div>`
      : '<p class="empty">No hay pedidos activos.</p>'}</div>
    <div class="card"><h2>Quién nos debe</h2>${d.length ? d.slice(0, 5).map(x => `<div class="row"><div>${esc(x.n)}${x.venc ? '<i class="tag bad">plazo vencido</i>' : ""}</div><b>${m(x.tot)}</b></div>`).join("") + '<div class="actions"><button class="o" data-t="cobros">Ver cobros</button></div>' : '<p class="empty">Nadie debe nada por ahora.</p>'}</div></div>`;
  },

  ventas() {
    const L = [...S.ventas].reverse().slice(0, 25);
    return `<datalist id="lc">${S.clientes.map(c => `<option value="${esc(c.nombre)}">`).join("")}</datalist><datalist id="lp">${S.productos.map(p => `<option value="${esc(p.nombre)}">`).join("")}</datalist>
    <div class="card"><h2>Nueva venta</h2><form data-f="venta">
      <label>Cliente<input name="cliente" list="lc" required autocomplete="off"></label>
      <label>Producto<input name="producto" list="lp" required autocomplete="off"></label>
      <label>Cantidad<input name="cant" type="number" min="1" value="1" required></label>
      <label>Precio unitario (S/)<input name="precio" type="number" min="0" step="0.01" required></label>
      <label>Costo unitario (S/)<input name="costo" type="number" min="0" step="0.01" value="0"></label>
      <label>Forma de pago<select name="tipo">${Object.entries(TIPO).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
      <label>Pagó ahora (S/)<input name="pago" type="number" min="0" step="0.01" placeholder="Automático"></label>
      <label>Recargo por crédito (S/)<input name="recargo" type="number" min="0" step="0.01" value="0"></label>
      <label>Fecha de la venta<input name="fecha" type="date" value="${hoy()}"></label>
      <label>Plazo para pagar<input name="vence" type="date"></label>
      <button>Guardar venta</button></form></div>
    <div class="card"><h2>Últimas ventas</h2>${L.length ? L.map(v => `<div class="row"><div>${esc(v.producto)}${v.cant > 1 ? " ×" + v.cant : ""}<small>${esc(v.cliente)} · ${fd(v.fecha)} · ${TIPO[v.tipo]}</small></div><div class="r"><b>${m(v.total)}</b><small>${saldo(v) > 0 ? "falta " + m(saldo(v)) : '<i class="tag ok">Pagado</i>'}</small></div>${ed("ventas", v.id)}${del("ventas", v.id)}</div>`).join("") : '<p class="empty">Aún no registras ventas.</p>'}</div>`;
  },

  cobros() {
    const d = deudores();
    if (!d.length) return `<div class="card"><h2>Cobros</h2><p class="empty">Nadie te debe nada. ¡Todo al día!</p></div>`;
    return d.map(x => {
      const l = waLink(x.n, "Hola " + x.n + ", te recordamos tu saldo pendiente de " + m(x.tot) + " con Maryflor. ¡Gracias!");
      return `<div class="card"><div class="row"><h2 style="margin:0">${esc(x.n)}${x.venc ? '<i class="tag bad">plazo vencido</i>' : ""}</h2><b class="serif" style="font-size:1.6rem">${m(x.tot)}</b></div>
      ${x.vs.map(v => `<div class="row"><div>${esc(v.producto)}<small>${fd(v.fecha)}${v.vence ? " · plazo " + fd(v.vence) : ""}${pag(v) ? " · abonó " + m(pag(v)) : ""}</small></div><span>${m(saldo(v))}</span></div>`).join("")}
      <div class="actions"><button data-a="abono" data-n="${esc(x.n)}">Registrar abono</button>${l ? `<a class="btn" target="_blank" rel="noopener" href="${l}">Recordar por WhatsApp</a>` : ""}</div></div>`;
    }).join("");
  },

  pedidos() {
    const act = S.pedidos.filter(p => p.estado !== "entregado"), en = e => act.filter(p => p.estado === e);
    const unid = arr => sum(arr, p => p.cant), deb = act.filter(p => psaldo(p) > 0), nDeb = new Set(deb.map(p => p.cliente)).size;

    // Lo que hay que pedir al catálogo, agrupado por origen y producto
    const g = {};
    en("anotado").forEach(p => {
      const o = p.origen || "Otro", k = p.producto.toLowerCase(); g[o] = g[o] || {};
      const it = g[o][k] = g[o][k] || { n: p.producto, c: 0, cl: [] }; it.c += p.cant; it.cl.push(p.cliente + (p.cant > 1 ? " ×" + p.cant : ""));
    });
    const porPedir = Object.entries(g).map(([o, its]) => `<div class="row" style="border:0;padding-bottom:0"><b>${esc(o)}</b><button class="o sm" data-a="pedirTodo" data-o="${esc(o)}">Marcar todo como pedido</button></div>` +
      Object.values(its).map(i => `<div class="row"><div>${esc(i.n)} ×${i.c}<small>${esc(i.cl.join(", "))}</small></div></div>`).join("")).join("");

    // Lista agrupada por cliente según el filtro
    const L = S.pedidos.filter(p => pf === "entregados" ? p.estado === "entregado" : p.estado !== "entregado" && (pf !== "debe" || psaldo(p) > 0));
    const gr = {}; L.forEach(p => (gr[p.cliente] = gr[p.cliente] || []).push(p));
    const nombres = Object.keys(gr).sort((x, y) => x.localeCompare(y, "es"));
    const fila = p => {
      const s = psaldo(p), v = p.ventaId && S.ventas.find(x => x.id === p.ventaId), sv = v ? saldo(v) : 0, sig = SIG[p.estado];
      const estado = p.estado === "entregado" ? (sv > 0 ? `<i class="tag bad">debe ${m(sv)}</i>` : '<i class="tag ok">Pagado</i>') : (s > 0 ? "falta " + m(s) : '<i class="tag ok">Pagado</i>');
      return `<div class="row"><div>${esc(p.producto)}${p.cant > 1 ? " ×" + p.cant : ""}<i class="tag ${TAGE[p.estado]}">${PED[p.estado]}</i><small>${[esc(p.origen), esc(p.campana), esc(p.nota), fd(p.fecha)].filter(Boolean).join(" · ")}</small>${sig ? `<div class="actions" style="margin-top:6px"><button class="o sm" data-a="pavanza" data-id="${p.id}">${sig[1]}</button></div>` : ""}</div><div class="r"><b>${m(ptotal(p))}</b><small>${estado}</small></div>${p.estado !== "entregado" ? ed("pedidos", p.id) : ""}${del("pedidos", p.id)}</div>`;
    };
    const tarjeta = nom => {
      const ps = gr[nom], tot = sum(ps, ptotal), sal = pf === "entregados" ? 0 : sum(ps, psaldo);
      const txt = `Hola ${nom}, te escribimos de Maryflor sobre tus pedidos:\n` + ps.map(p => `• ${p.producto}${p.cant > 1 ? " ×" + p.cant : ""} (${PED[p.estado]})`).join("\n") + `\nTotal ${m(tot)}` + (sal > 0 ? ` · te falta pagar ${m(sal)}` : "") + ". ¡Gracias!";
      const l = pf === "entregados" ? "" : waLink(nom, txt);
      return `<div class="card"><div class="row"><h2 style="margin:0">${esc(nom)}${sal > 0 ? `<i class="tag bad">debe ${m(sal)}</i>` : ""}</h2><b class="serif" style="font-size:1.4rem">${m(tot)}</b></div>
        ${ps.map(fila).join("")}
        ${pf !== "entregados" && (sal > 0 || l) ? `<div class="actions">${sal > 0 ? `<button data-a="pabono" data-n="${esc(nom)}">Registrar abono</button>` : ""}${l ? `<a class="btn" target="_blank" rel="noopener" href="${l}">Enviar resumen por WhatsApp</a>` : ""}</div>` : ""}</div>`;
    };
    const vacio = { activos: "No hay pedidos activos.", debe: "Nadie tiene pagos pendientes en pedidos sin entregar.", entregados: "Aún no hay pedidos entregados." }[pf];
    return `<datalist id="lc">${S.clientes.map(c => `<option value="${esc(c.nombre)}">`).join("")}</datalist><datalist id="lp">${S.productos.map(p => `<option value="${esc(p.nombre)}">`).join("")}</datalist>
    <div class="kpis">
      ${kpi("Por pedir al catálogo", en("anotado").length, unid(en("anotado")) + " unidad(es)")}
      ${kpi("Pedidos hechos", en("pedido").length, "esperando que lleguen")}
      ${kpi("Listos para entregar", en("llego").length, unid(en("llego")) + " unidad(es)")}
      ${kpi("Falta cobrar", m(sum(act, psaldo)), nDeb + " cliente(s)")}
    </div>
    <div class="card"><h2>Nuevo pedido de cliente</h2><form data-f="pedido">
      <label>Cliente<input name="cliente" list="lc" required autocomplete="off"></label>
      <label>Producto<input name="producto" list="lp" required autocomplete="off"></label>
      <label>Cantidad<input name="cant" type="number" min="1" value="1" required></label>
      <label>Precio de venta (S/)<input name="precio" type="number" min="0" step="0.01" required></label>
      <label>Costo unitario (S/)<input name="costo" type="number" min="0" step="0.01" value="0"></label>
      <label>Catálogo / origen<select name="origen"><option>Yanbal</option><option>Natura/Ekos</option><option>Avon</option><option>Victoria’s Secret</option><option>Temu</option><option>Otro</option></select></label>
      <label>Campaña o detalle<input name="campana" placeholder="Ej. C-15, color rojo"></label>
      <label>Adelanto (S/)<input name="pago" type="number" min="0" step="0.01" value="0"></label>
      <label>Fecha del pedido<input name="fecha" type="date" value="${hoy()}"></label>
      <button>Guardar pedido</button></form></div>
    ${porPedir ? `<div class="card"><h2>Por pedir al catálogo</h2><p class="s2" style="margin-top:0">Pedidos anotados que aún no has hecho, sumados por producto.</p>${porPedir}</div>` : ""}
    <div class="actions" style="margin:0 0 12px"><div class="seg">${[["activos", "Activos"], ["debe", "Falta pagar"], ["entregados", "Entregados"]].map(([k, t]) => `<button data-pf="${k}" aria-pressed="${k === pf}">${t}</button>`).join("")}</div></div>
    ${nombres.length ? nombres.map(tarjeta).join("") : `<div class="card"><p class="empty">${vacio}</p></div>`}
    <p class="s2">Al entregar un pedido pasa a Ventas (con sus abonos) y, si falta pagar, aparece en Cobros.</p>`;
  },

  paquetes() {
    const cam = S.paquetes.filter(p => p.estado === "camino"), ll = S.paquetes.filter(p => p.estado !== "camino");
    return `<datalist id="lc">${S.clientes.map(c => `<option value="${esc(c.nombre)}">`).join("")}</datalist>
    <div class="card"><h2>Nuevo paquete</h2><form data-f="paquete">
      <label>Nombre (ej. Temu paquete M)<input name="nombre" required></label>
      <label>Origen<select name="origen"><option>Temu</option><option>Natura</option><option>Avon</option><option>Yanbal</option><option>Proveedor local</option><option>Otro</option></select></label>
      <label>Llegada estimada<input name="fecha" type="date"></label>
      <button>Crear paquete</button></form></div>
    ${cam.map(p => `<div class="card"><div class="row"><h2 style="margin:0">${esc(p.nombre)}<i class="tag">${esc(p.origen)}</i></h2><b class="serif" style="font-size:1.4rem">${m(sum(p.items, i => i.cant * i.costo))}</b></div>
      ${p.items.map(i => `<div class="row"><div>${esc(i.producto)} ×${i.cant}<small>costo ${m(i.costo)} · precio ${m(i.precio)}${i.para ? " · para " + esc(i.para) : ""}</small></div><button class="x" data-a="delitem" data-p="${p.id}" data-id="${i.id}" aria-label="Quitar">✕</button></div>`).join("") || '<p class="empty">Aún no agregas productos.</p>'}
      <form data-f="item" style="margin-top:10px"><input type="hidden" name="pid" value="${p.id}">
        <label>Producto<input name="producto" required></label><label>Cant.<input name="cant" type="number" min="1" value="1"></label>
        <label>Costo unit.<input name="costo" type="number" min="0" step="0.01"></label><label>Precio venta<input name="precio" type="number" min="0" step="0.01"></label>
        <label>Para (cliente, opcional)<input name="para" list="lc" autocomplete="off"></label><button class="o">Agregar producto</button></form>
      <div class="actions"><button data-a="llego" data-id="${p.id}">Ya llegó</button><button class="o" data-a="edit" data-c="paquetes" data-id="${p.id}">Editar</button><button class="o" data-a="del" data-c="paquetes" data-id="${p.id}">Eliminar paquete</button></div></div>`).join("") || '<div class="card"><p class="empty">No hay paquetes por llegar.</p></div>'}
    ${ll.length ? `<div class="card"><h2>Ya llegaron</h2>${ll.map(p => `<div class="row"><div>${esc(p.nombre)}<i class="tag ok">${esc(p.origen)}</i><small>${p.items.length} producto(s) · llegó ${fd(p.llego)}</small></div>${ed("paquetes", p.id)}${del("paquetes", p.id)}</div>`).join("")}</div>` : ""}`;
  },

  stock() {
    return `<div class="card"><h2>Agregar al stock</h2><form data-f="stock"><label>Producto<input name="nombre" required></label><label>Marca<select name="marca"><option>Yanbal</option><option>Avon</option><option>Natura/Ekos</option><option>Victoria’s Secret</option><option>Temu</option><option>Otro</option></select></label>
      <label>Cantidad<input name="cant" type="number" min="1" value="1" required></label><label>Costo unit. (S/)<input name="costo" type="number" min="0" step="0.01" required></label><label>Precio venta (S/)<input name="precio" type="number" min="0" step="0.01" required></label><label>¿Es una compra nueva?<select name="compra"><option value="no">No, ya lo tenía</option><option value="si">Sí, la acabo de comprar</option></select></label><button>Agregar al stock</button></form></div>
    <div class="card"><h2>Productos en stock</h2><p class="s2">Inventario: ${sum(S.productos, p => p.stock)} unidades · a costo ${m(sum(S.productos, p => p.stock * p.costo))} · a precio de venta ${m(sum(S.productos, p => p.stock * p.precio))}</p>${S.productos.map(p => `<div class="row"><div>${esc(p.nombre)}${p.stock < 1 ? '<i class="tag bad">agotado</i>' : ""}<small>${esc(p.marca)} · costo ${m(p.costo)} · precio ${m(p.precio)}</small></div><div class="r"><b>${p.stock}</b><small>en stock</small></div>${ed("productos", p.id)}${del("productos", p.id)}</div>`).join("") || '<p class="empty">Aún no hay productos en stock.</p>'}</div>`;
  },

  clientes() {
    return `<div class="card"><h2>Nuevo cliente</h2><form data-f="cli"><label>Nombre<input name="nombre" required></label><label>Teléfono (WhatsApp)<input name="tel" inputmode="tel"></label><button>Guardar cliente</button></form></div>
    <div class="card"><h2>Clientes (${S.clientes.length})</h2>${S.clientes.map(c => {
      const d = sum(S.ventas.filter(v => v.cliente === c.nombre), saldo), np = S.pedidos.filter(p => p.cliente === c.nombre && p.estado !== "entregado").length;
      return `<div class="row"><div>${esc(c.nombre)}${d > 0 ? `<i class="tag bad">debe ${m(d)}</i>` : ""}${np ? `<i class="tag info">${np} pedido(s)</i>` : ""}<small>${esc(c.tel) || "sin teléfono"}</small></div>${ed("clientes", c.id)}${del("clientes", c.id)}</div>`;
    }).join("") || '<p class="empty">Aún no hay clientes.</p>'}</div>`;
  },

  caja() {
    const pos = { prestamo: 1, ingreso: 1 }, f = fin();
    return `<div class="kpis"><div class="kpi"><span class="l">Dinero en caja</span><b class="n">${m(f.caja)}</b></div><div class="kpi"><span class="l">Deuda por préstamos</span><b class="n">${m(f.deuda)}</b></div></div>
    <div class="card"><h2>Dinero que hay en caja</h2><p class="s2">Escribe cuánto dinero tienen hoy en caja. La app guarda la diferencia como un ajuste (aparece en Movimientos y se puede deshacer).</p><form data-f="ajuste"><label>Dinero en caja (S/)<input name="real" type="number" step="0.01" value="${(+f.caja).toFixed(2)}" required></label><button>Guardar dinero en caja</button></form></div>
    <div class="card"><h2>Registrar movimiento</h2><form data-f="mov"><label>Tipo<select name="tipo">${Object.entries(MOV).filter(([k]) => k !== "compra" && k !== "ajuste").map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label><label>Concepto<input name="concepto" required></label><label>Monto (S/)<input name="monto" type="number" min="0" step="0.01" required></label><button>Guardar movimiento</button></form></div>
    <div class="card"><h2>Movimientos</h2>${[...S.movs].reverse().slice(0, 40).map(x => { const up = x.tipo === "ajuste" ? x.monto >= 0 : pos[x.tipo]; return `<div class="row"><div>${esc(x.concepto)}<small>${fd(x.fecha)} · ${MOV[x.tipo]}</small></div><b style="color:var(${up ? "--ok" : "--bad"})">${up ? "+" : "−"}${m(Math.abs(x.monto))}</b>${x.tipo === "ajuste" ? "" : ed("movs", x.id)}${del("movs", x.id)}</div>`; }).join("") || '<p class="empty">Aún no hay movimientos.</p>'}</div>`;
  },

  pandero() {
    return `<div class="card"><h2>Nuevo pandero</h2><form data-f="pandero">
      <label>Nombre<input name="nombre" required></label>
      <label>Cuota semanal (S/)<input name="cuota" type="number" min="0" step="0.01" value="10"></label>
      <label>Semana actual<input name="semana" type="number" min="1" step="1" value="1"></label>
      <label style="grid-column:1/-1">Participantes (separados por coma)<input name="parts" required></label>
      <label style="grid-column:1/-1">Ya ganaron, en orden (opcional, separados por coma)<input name="gan"></label>
      <button>Crear pandero</button></form></div>
    ${S.panderos.map(panderoCard).join("") || '<div class="card"><p class="empty">Aún no hay panderos.</p></div>'}`;
  },

  historial() {
    return `<div class="card"><h2>Historial de cambios</h2><p class="s2">Cada cambio queda guardado. “Volver aquí” regresa al estado anterior a ese cambio (se deshace ese y todos los posteriores).</p>${hist.map((x, i) => ({ x, i })).reverse().map(({ x, i }) => `<div class="row"><div>${esc(x.label)}<small>${new Date(x.t).toLocaleString("es-PE", { dateStyle: "short", timeStyle: "short" })}</small></div><button class="o" data-a="volver" data-id="${i}">Volver aquí</button></div>`).join("") || '<p class="empty">Aún no hay cambios que deshacer.</p>'}</div>`;
  },

  copia() {
    return `<div class="card"><h2>Copia de seguridad</h2><p class="s2">Tus datos se guardan en este dispositivo. Descarga una copia con frecuencia; con ella puedes recuperarlos o llevarlos a otro dispositivo.</p><div class="actions"><button data-a="exp">Descargar copia</button><button class="o" data-a="imp">Cargar copia</button><input type="file" id="imp" accept=".json" hidden></div></div>
    <div class="card"><h2>Borrar todo</h2><p class="s2">Borra todos los datos de la app. Puedes deshacerlo desde el Historial.</p><div class="actions"><button class="o" data-a="borrarTodo">Borrar todos los datos</button></div></div>`;
  }
};

const TIT = { inicio: "Inicio", ventas: "Ventas", cobros: "Cobros", pedidos: "Pedidos de clientes", paquetes: "Paquetes", stock: "Stock", clientes: "Clientes", caja: "Caja y préstamos", pandero: "Pandero", historial: "Historial de cambios", copia: "Copia de seguridad" };
const NL = { pedidos: "Pedidos", caja: "Caja", historial: "Historial", copia: "Copia" };
const IC = { inicio: "M3 11l9-8 9 8M5 10v10h14V10", ventas: "M5 20V10M12 20V4M19 20v-7", cobros: "M3 7h18v12H3zM3 7l3-3h12l3 3M16 13h2",
  pedidos: "M8 4h8v3H8zM6 5.5V21h12V5.5M9 12h6M9 16h4", paquetes: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
  stock: "M4 7h16v13H4zM9 7V4h6v3M9 12h6", clientes: "M16 20v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7M21 20v-1a4 4 0 00-3-3.9M16 4.1a3.5 3.5 0 010 6.8",
  caja: "M12 2v20M17 6H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6", pandero: "M21 12a9 9 0 11-3-6.7L21 8M21 3v5h-5", historial: "M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z", copia: "M12 3v12m0 0l-4-4m4 4l4-4M4 21h16" };

function render() {
  $("#nav").innerHTML = Object.keys(TIT).map(k => `${k === "stock" ? '<i class="sp"></i>' : ""}<button data-t="${k}"${k === tab ? ' aria-current="page"' : ""}><svg viewBox="0 0 24 24"><path d="${IC[k]}"/></svg>${NL[k] || TIT[k]}</button>`).join("");
  $("#ttl").textContent = TIT[tab];
  $("#act").innerHTML = (tab === "inicio" ? `<div class="seg">${[7, 30, 90].map(n => `<button data-r="${n}" aria-pressed="${n === rango}">${n} días</button>`).join("")}</div>` : "") +
    `<button class="o" data-a="undo"${hist.length ? "" : " disabled"} title="${hist.length ? esc(hist[hist.length - 1].label) : "Nada que deshacer"}">↶ Deshacer</button>` +
    (tab === "inicio" ? '<button data-t="ventas">+ Nueva venta</button>' : "");
  $("#v").innerHTML = V[tab]();
}

// ---------- Formularios ----------
const H = {
  venta: f => {
    const cant = +f.cant, precio = +f.precio, rec = +f.recargo || 0, total = cant * precio + rec, c = cliente(f.cliente);
    const p = S.productos.find(x => x.nombre.toLowerCase() === f.producto.trim().toLowerCase()); if (p) p.stock = Math.max(0, p.stock - cant);
    const ab = f.pago !== "" ? +f.pago : (f.tipo === "contado" || f.tipo === "sorteo" ? total : 0);
    S.ventas.push({ id: uid(), fecha: f.fecha || hoy(), cliente: c.nombre, producto: f.producto.trim(), cant, precio, costo: +f.costo || 0, recargo: rec, total, tipo: f.tipo, vence: f.vence, abonos: ab ? [{ f: f.fecha || hoy(), m: Math.min(ab, total) }] : [] });
  },
  pedido: f => {
    const c = cliente(f.cliente), cant = +f.cant || 1, precio = +f.precio || 0, ad = Math.min(+f.pago || 0, cant * precio);
    S.pedidos.push({ id: uid(), fecha: f.fecha || hoy(), cliente: c.nombre, producto: f.producto.trim(), cant, precio, costo: +f.costo || 0, origen: f.origen, campana: f.campana.trim(), nota: "",
      estado: "anotado", abonos: ad > 0 ? [{ f: hoy(), m: ad }] : [], ventaId: "" });
  },
  paquete: f => S.paquetes.push({ id: uid(), nombre: f.nombre.trim(), origen: f.origen, fecha: f.fecha, estado: "camino", items: [] }),
  item: f => {
    const p = S.paquetes.find(x => x.id === f.pid), c = +f.cant || 1, cs = +f.costo || 0;
    p.items.push({ id: uid(), producto: f.producto.trim(), cant: c, costo: cs, precio: +f.precio || 0, para: f.para.trim() });
    mov("compra", `Compra: ${f.producto.trim()} (${p.nombre})`, c * cs, p.origen);
  },
  stock: f => { const c = +f.cant, cs = +f.costo; upsert(f.nombre.trim(), f.marca, cs, +f.precio, c); if (f.compra === "si") mov("compra", "Compra: " + f.nombre.trim(), c * cs, f.marca); },
  cli: f => { cliente(f.nombre).tel = f.tel.trim(); },
  mov: f => mov(f.tipo, f.concepto.trim(), f.monto),
  ajuste: f => { const d = Math.round((+f.real - fin().caja) * 100) / 100; if (d) mov("ajuste", "Ajuste de caja (quedó en " + m(+f.real) + ")", d); },
  pandero: f => {
    const parts = lista(f.parts); parts.forEach(cliente);
    const gan = lista(f.gan).map(x => canon(parts, x)).filter(Boolean);
    S.panderos.push({ id: uid(), nombre: f.nombre.trim(), cuota: +f.cuota || 0, parts, ganadores: gan, pagos: {},
      semana: Math.min(Math.max(Math.round(+f.semana) || gan.length || 1, 1), Math.max(parts.length, 1)) });
  },
  pganador: f => {
    const p = S.panderos.find(x => x.id === f.pid);
    if (p && f.quien && p.ganadores.length < p.semana && !p.ganadores.includes(f.quien)) { p.ganadores.push(f.quien); lab = `Ganador semana ${p.ganadores.length}: ${f.quien}`; }
  }
};
document.addEventListener("submit", e => {
  const k = e.target.dataset.f; if (!k) return; e.preventDefault();
  pre = JSON.stringify(S); lab = LBL[k] || "Cambio"; H[k](Object.fromEntries(new FormData(e.target))); e.target.reset(); save();
});
// Al escribir un producto que ya está en stock, se rellenan precio y costo
document.addEventListener("input", e => {
  const f = e.target.form; if (e.target.name !== "producto" || !["venta", "pedido"].includes(f?.dataset.f)) return;
  const p = S.productos.find(x => x.nombre.toLowerCase() === e.target.value.trim().toLowerCase());
  if (p) { f.elements.precio.value = p.precio; f.elements.costo.value = p.costo; }
});

// ---------- Acciones ----------
document.addEventListener("click", async e => {
  const r = e.target.closest("[data-r]"); if (r) { rango = +r.dataset.r; render(); return; }
  const t = e.target.closest("[data-t]"); if (t) { tab = t.dataset.t; render(); scrollTo(0, 0); return; }
  const fl = e.target.closest("[data-pf]"); if (fl) { pf = fl.dataset.pf; render(); return; }
  const wk = e.target.closest("[data-wk],[data-wset]");
  if (wk) { const k = S.panderos.find(x => x.id === wk.dataset.id); if (k) { pv[k.id] = Math.min(Math.max(wk.dataset.wset ? +wk.dataset.wset : vw(k) + +wk.dataset.wk, 1), Math.max(k.parts.length, 1)); render(); } return; }
  const b = e.target.closest("[data-a]"); if (!b) return;
  const { a, c, id, n, p } = b.dataset;
  if (a !== "undo" && a !== "exp" && a !== "imp" && a !== "volver") { pre = JSON.stringify(S); lab = LBL[a] || "Cambio"; }

  if (a === "del") {
    const it = S[c].find(x => x.id === id), nom = it?.nombre || it?.producto || it?.concepto || "este registro";
    if (await dlg("¿Eliminar " + esc(nom) + "? Podrás deshacerlo desde el Historial.")) { lab = "Eliminado: " + nom; S[c] = S[c].filter(x => x.id !== id); save(); }
  }
  if (a === "edit") {
    const it = S[c].find(x => x.id === id); if (!it) return;
    const nm = x => x.nombre || x.producto || x.concepto, vista = c === "panderos" ? { ...it, parts: it.parts.join(", ") } : it;
    const r = await fdlg("Editar: " + nm(it), EF[c], vista); if (!r) return;
    const old = it.nombre;
    if (c === "panderos") aplicarPandero(it, r);
    else EF[c].forEach(([k, , t]) => { it[k] = t === "number" ? +r[k] || 0 : r[k].trim(); });
    if (c === "clientes" && old !== it.nombre) renombrarCliente(old, it.nombre);
    if (c === "ventas") { it.cliente = cliente(it.cliente).nombre; it.total = it.cant * it.precio + it.recargo; }
    if (c === "pedidos") it.cliente = cliente(it.cliente).nombre;
    lab = "Editado: " + nm(it); save();
  }
  if (a === "delitem") { const k = S.paquetes.find(x => x.id === p); k.items = k.items.filter(x => x.id !== id); save(); }
  if (a === "abono" || a === "pabono") {
    const esP = a === "pabono", f = esP ? (x => x.estado !== "entregado") : (() => true);
    const vs = (esP ? S.pedidos.filter(v => v.estado !== "entregado" && v.cliente === n && psaldo(v) > 0) : S.ventas.filter(v => v.cliente === n && saldo(v) > 0)).sort((x, y) => x.fecha.localeCompare(y.fecha));
    const sal = esP ? psaldo : saldo, deb = sum(vs, sal);
    let r = parseFloat(await dlg(`¿Cuánto abonó ${esc(n)}? Debe ${m(deb)}`, true)); if (!(r > 0)) return;
    vs.forEach(v => { const x = Math.min(r, sal(v)); if (x > 0) { v.abonos.push({ f: hoy(), m: x }); r -= x; } }); save();
  }
  if (a === "pavanza") {
    const k = S.pedidos.find(x => x.id === id); if (!k || !SIG[k.estado]) return;
    if (k.estado === "llego") {
      const s = psaldo(k);
      if (!await dlg(`Entregar ${esc(k.producto)} a ${esc(k.cliente)}. ` + (s > 0 ? `Faltan ${m(s)} y pasará a Cobros.` : "Ya está pagado."))) return;
      entregar(k); lab = "Pedido entregado: " + k.producto;
    } else { k.estado = SIG[k.estado][0]; lab = PED[k.estado] + ": " + k.producto; }
    save();
  }
  if (a === "pedirTodo") { const o = b.dataset.o; S.pedidos.forEach(x => { if (x.estado === "anotado" && (x.origen || "Otro") === o) x.estado = "pedido"; }); lab = "Pedidos hechos: " + o; save(); }
  if (a === "llego") {
    const k = S.paquetes.find(x => x.id === id);
    k.items.forEach(i => {
      if (i.para) S.ventas.push({ id: uid(), fecha: hoy(), cliente: cliente(i.para).nombre, producto: i.producto, cant: i.cant, precio: i.precio, costo: i.costo, recargo: 0, total: i.cant * i.precio, tipo: "credito", vence: "", abonos: [] });
      else upsert(i.producto, k.origen, i.costo, i.precio, i.cant);
    });
    k.estado = "llego"; k.llego = hoy(); save();
  }
  // Pandero
  if (a === "ppago") {
    const k = S.panderos.find(x => x.id === id), s = b.dataset.s, l = k.pagos[s] = k.pagos[s] || [], i = l.indexOf(n);
    lab = (i < 0 ? "Pago registrado: " : "Pago quitado: ") + n + " (semana " + s + ")"; i < 0 ? l.push(n) : l.splice(i, 1); save();
  }
  if (a === "sortear") {
    const k = S.panderos.find(x => x.id === id), libres = k.parts.filter(x => !k.ganadores.includes(x));
    if (k.ganadores.length >= k.semana) return toast("Esta semana ya tiene ganador/a.");
    if (!libres.length) return toast("Todos ya ganaron. El pandero terminó.");
    const g = libres[Math.floor(Math.random() * libres.length)]; k.ganadores.push(g); lab = `Sorteo semana ${k.ganadores.length}: ${g}`; save();
  }
  if (a === "avanzar") { const k = S.panderos.find(x => x.id === id); if (k.semana < k.parts.length) { k.semana++; pv[k.id] = k.semana; lab = `${k.nombre}: semana ${k.semana}`; save(); } }
  if (a === "quitarGan") {
    const k = S.panderos.find(x => x.id === id);
    if (k.ganadores.length && await dlg("¿Quitar a " + esc(k.ganadores[k.ganadores.length - 1]) + " como ganador/a de la semana " + k.ganadores.length + "?")) { lab = "Ganador quitado: " + k.ganadores[k.ganadores.length - 1]; k.ganadores.pop(); save(); }
  }
  // Historial y copias
  if (a === "undo") restore(hist.length - 1);
  if (a === "volver") { const x = hist[+id]; if (x && await dlg("¿Volver a antes de «" + esc(x.label) + "»? Se deshará eso y todo lo posterior.")) restore(+id); }
  if (a === "borrarTodo" && await dlg("Se borrarán TODOS los datos de la app. Podrás deshacerlo desde el Historial. ¿Continuar?")) { S = fresh(); save(); }
  if (a === "exp") { const l = document.createElement("a"); l.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: "application/json" })); l.download = "maryflor-copia-" + hoy() + ".json"; l.click(); }
  if (a === "imp") $("#imp").click();
});
document.addEventListener("change", e => {
  if (e.target.id !== "imp") return;
  const r = new FileReader();
  r.onload = () => { try { pre = JSON.stringify(S); lab = "Copia cargada"; S = { ...fresh(), ...JSON.parse(r.result) }; migrar(); save(); } catch { toast("Archivo no válido."); } };
  r.readAsText(e.target.files[0]);
});
document.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && hist.length) { e.preventDefault(); restore(hist.length - 1); }
});

render();
