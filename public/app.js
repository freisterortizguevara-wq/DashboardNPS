let charts = {};

const $ = id => document.getElementById(id);

// --- MULTIFILTRO ---
const FILTROS = {
  mes:      { panel:'panel-mes',      toggle:'#multi-mes .multi-toggle' },
  region:   { panel:'panel-region',   toggle:'#multi-region .multi-toggle' },
  canal:    { panel:'panel-canal',    toggle:'#multi-canal .multi-toggle' },
  segmento: { panel:'panel-segmento', toggle:'#multi-segmento .multi-toggle' },
  motivo:   { panel:'panel-motivo',   toggle:'#multi-motivo .multi-toggle' },
};

function qsFiltros(){
  const p = new URLSearchParams();
  for (const key of Object.keys(FILTROS)){
    const panel = document.getElementById(FILTROS[key].panel);
    if (!panel) continue;
    const seleccionados = [...panel.querySelectorAll('input:checked')].map(c => c.value);
    if (seleccionados.length > 0) p.set(key, seleccionados.join(','));
  }
  return p.toString();
}

async function cargarFiltros(){
  const r = await fetch('/api/filtros');
  const d = await r.json();

  const llenar = (key, arr) => {
    const panel = document.getElementById(FILTROS[key].panel);
    if (!panel) return;
    panel.innerHTML = arr.map(v => `
      <label><input type="checkbox" value="${v}"> ${v}</label>
    `).join('');
  };

  llenar('mes', d.mes);
  llenar('region', d.region);
  llenar('canal', d.canal);
  llenar('segmento', d.segmento);
  llenar('motivo', d.motivo);

  // Abrir/cerrar paneles
  document.querySelectorAll('.multi-toggle').forEach(btn=>{
    btn.addEventListener('click', (e)=>{
      e.stopPropagation();
      document.querySelectorAll('.multi-panel').forEach(p => {
        if (p.id !== 'panel-' + btn.dataset.target) p.classList.remove('open');
      });
      document.getElementById('panel-' + btn.dataset.target).classList.toggle('open');
    });
  });

  // Cerrar al hacer clic fuera
  document.addEventListener('click', ()=> {
    document.querySelectorAll('.multi-panel').forEach(p => p.classList.remove('open'));
  });

  // Actualizar texto del botón toggle
  document.querySelectorAll('.multi-panel').forEach(panel=>{
    panel.addEventListener('change', ()=>{
      const key = panel.id.replace('panel-','');
      const btn = document.querySelector(`#multi-${key} .multi-toggle`);
      if (!btn) return;
      const checks = panel.querySelectorAll('input:checked');
      if (checks.length === 0) btn.textContent = 'Todos ▾';
      else if (checks.length === 1) btn.textContent = checks[0].value + ' ▾';
      else btn.textContent = `${checks.length} seleccionados ▾`;
    });
  });
}

// --- DASHBOARD ---
async function cargarDashboard(){
  const qs = qsFiltros();
  const r = await fetch('/api/dashboard' + (qs ? '?' + qs : ''));
  const d = await r.json();
  pintarKPIs(d);
  pintarGraficas(d);
  pintarTablas(d);
  pintarFoco(d);
  pintarIA(d);
  pintarMapa(d.por_region);
}

function pintarKPIs(d){
  $('kpi-nps').textContent = d.total.nps;
  $('kpi-prom').textContent = d.total.prom + '%';
  $('kpi-pas').textContent = d.total.pas + '%';
  $('kpi-det').textContent = d.total.det + '%';
  $('kpi-n').textContent = d.total.n;
}

function crearChart(id, cfg){
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart($(id), cfg);
}

const colorNPS = v => v < 0 ? '#ff5c5c' : (v < 8 ? '#f5a623' : '#2ecc71');

function pintarGraficas(d){
  crearChart('chartEvolucion', {
    type:'line',
    data:{ labels:d.por_mes.labels, datasets:[{
      label:'NPS', data:d.por_mes.nps, borderColor:'#4da3ff',
      backgroundColor:'rgba(77,163,255,.15)', fill:true, tension:.35, pointRadius:4
    }]},
    options:{ plugins:{legend:{display:false}}, scales:{ y:{ticks:{color:'#8ea3c7'}}, x:{ticks:{color:'#8ea3c7'}} } }
  });

  crearChart('chartComposicion', {
    type:'bar',
    data:{ labels:d.por_mes.labels, datasets:[
      {label:'Promotores', data:d.por_mes.prom, backgroundColor:'#2ecc71'},
      {label:'Pasivos', data:d.por_mes.pas, backgroundColor:'#f5a623'},
      {label:'Detractores', data:d.por_mes.det, backgroundColor:'#ff5c5c'}
    ]},
    options:{ scales:{ x:{stacked:true}, y:{stacked:true} }, plugins:{legend:{labels:{color:'#e7eefc',boxWidth:10}} } }
  });

  crearChart('chartRegion', {
    type:'bar',
    data:{ labels:d.por_region.labels, datasets:[{
      label:'NPS', data:d.por_region.nps, backgroundColor:d.por_region.nps.map(colorNPS)
    }]},
    options:{ plugins:{legend:{display:false}}, scales:{ y:{ticks:{color:'#8ea3c7'}}, x:{ticks:{color:'#8ea3c7'}} } }
  });

  crearChart('chartCanal', {
    type:'bar',
    data:{ labels:d.por_canal.labels, datasets:[{
      label:'NPS', data:d.por_canal.nps, backgroundColor:d.por_canal.nps.map(colorNPS)
    }]},
    options:{ indexAxis:'y', plugins:{legend:{display:false}}, scales:{ x:{ticks:{color:'#8ea3c7'}}, y:{ticks:{color:'#8ea3c7'}} } }
  });

  crearChart('chartSegmento', {
    type:'doughnut',
    data:{ labels:d.por_segmento.labels, datasets:[{
      data:d.por_segmento.nps, backgroundColor:['#4da3ff','#7b5cff','#2ecc71']
    }]},
    options:{ plugins:{legend:{position:'bottom',labels:{color:'#e7eefc'}}} }
  });

  crearChart('chartMotivo', {
    type:'bar',
    data:{ labels:d.por_motivo.labels, datasets:[{
      label:'NPS', data:d.por_motivo.nps, backgroundColor:d.por_motivo.nps.map(colorNPS)
    }]},
    options:{ plugins:{legend:{display:false}}, scales:{ y:{ticks:{color:'#8ea3c7'}}, x:{ticks:{color:'#8ea3c7'}} } }
  });
}

function pintarTablas(d){
  // Región
  const tR = document.querySelector('#tablaRegion tbody');
  tR.innerHTML = d.por_region.labels.map((l,i)=>`
    <tr><td>${l}</td><td>${d.por_region.nps[i]}</td>
        <td>${d.por_region.prom[i] ?? '—'}</td>
        <td>${d.por_region.det[i] ?? '—'}</td>
        <td>${d.por_region.n[i]}</td></tr>`).join('');

  // Detalle (canal + segmento + motivo)
  const tD = document.querySelector('#tablaDetalle tbody');
  const bloques = [
    ['Canal', d.por_canal],
    ['Segmento', d.por_segmento],
    ['Motivo', d.por_motivo],
  ];
  tD.innerHTML = bloques.flatMap(([nombre, obj]) =>
    obj.labels.map((l,i)=>`
      <tr><td>${nombre}</td><td>${l}</td><td>${obj.nps[i]}</td>
          <td>${obj.prom[i] ?? '—'}</td><td>${obj.pas[i] ?? '—'}</td>
          <td>${obj.det[i] ?? '—'}</td><td>${obj.n[i]}</td></tr>`)
  ).join('');
}

function pintarFoco(d){
  const cont = $('focus-list'); cont.innerHTML = '';
  const min = arr => Math.min(...arr);
  const items = [
    {t:'Región', labels:d.por_region.labels, nps:d.por_region.nps, idx:d.por_region.nps.indexOf(min(d.por_region.nps))},
    {t:'Canal', labels:d.por_canal.labels, nps:d.por_canal.nps, idx:d.por_canal.nps.indexOf(min(d.por_canal.nps))},
    {t:'Segmento', labels:d.por_segmento.labels, nps:d.por_segmento.nps, idx:d.por_segmento.nps.indexOf(min(d.por_segmento.nps))},
    {t:'Motivo', labels:d.por_motivo.labels, nps:d.por_motivo.nps, idx:d.por_motivo.nps.indexOf(min(d.por_motivo.nps))},
  ];
  items.forEach(p=>{
    const div = document.createElement('div');
    div.className='focus-item';
    div.innerHTML = `<div><b>${p.t}: ${p.labels[p.idx]}</b><br><small>NPS ${p.nps[p.idx]}</small></div><div>🔴</div>`;
    cont.appendChild(div);
  });
}

/* ---------- MAPA LEAFTLET ---------- */
let mapa = null;
let geoLayer = null;

const REGIONES_GEO = {
  type:"FeatureCollection",
  features:[
    { type:"Feature", properties:{nombre:"Costa"}, geometry:{ type:"Polygon", coordinates:[[
      [-76.5,8.5],[-75.0,10.5],[-74.0,11.0],[-72.5,11.0],[-71.5,10.5],[-73.0,9.5],[-74.5,9.0],[-75.5,8.5],[-76.5,8.5]
    ]]}},
    { type:"Feature", properties:{nombre:"Antioquia"}, geometry:{ type:"Polygon", coordinates:[[
      [-76.8,8.5],[-75.5,8.5],[-74.5,8.0],[-74.0,7.0],[-74.5,5.8],[-75.5,5.5],[-76.5,6.0],[-76.8,7.0],[-76.8,8.5]
    ]]}},
    { type:"Feature", properties:{nombre:"Bogotá"}, geometry:{ type:"Polygon", coordinates:[[
      [-74.5,5.2],[-73.8,5.2],[-73.6,4.5],[-74.0,4.0],[-74.6,4.3],[-74.5,5.2]
    ]]}},
    { type:"Feature", properties:{nombre:"Occidente"}, geometry:{ type:"Polygon", coordinates:[[
      [-77.5,7.0],[-76.8,7.0],[-76.0,6.0],[-75.8,4.5],[-76.5,3.5],[-77.5,4.0],[-77.5,7.0]
    ]]}},
    { type:"Feature", properties:{nombre:"Oriente"}, geometry:{ type:"Polygon", coordinates:[[
      [-73.5,8.0],[-71.5,8.0],[-70.5,7.0],[-70.0,5.5],[-71.0,4.5],[-72.5,4.5],[-73.5,5.0],[-73.5,8.0]
    ]]}},
    { type:"Feature", properties:{nombre:"Sur"}, geometry:{ type:"Polygon", coordinates:[[
      [-76.0,3.5],[-74.0,3.5],[-72.5,4.0],[-71.0,3.0],[-70.0,1.0],[-71.0,-1.0],[-73.0,-2.0],[-74.5,-1.5],[-75.5,0.0],[-76.0,1.5],[-76.0,3.5]
    ]]}}
  ]
};

function pintarMapa(porRegion){
  const datos = {};
  porRegion.labels.forEach((l,i)=> datos[l] = porRegion.nps[i]);

  if (!mapa){
    mapa = L.map('mapa-colombia', {
      center:[4.5,-74.0], zoom:5,
      minZoom:4, maxZoom:8,
      attributionControl:false,
      scrollWheelZoom:false
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom:19, opacity:0.55
    }).addTo(mapa);
    mapa.fitBounds([[ -4.5, -79.5 ],[ 13.5, -66.5 ]]);
  }

  if (geoLayer) geoLayer.remove();

  geoLayer = L.geoJSON(REGIONES_GEO, {
    style: f => {
      const nps = datos[f.properties.nombre] ?? 0;
      return {
        fillColor: colorNPS(nps),
        weight:1.5, color:'#0b1220', fillOpacity:0.75
      };
    },
    onEachFeature: (f, layer)=>{
      const nombre = f.properties.nombre;
      const nps = datos[nombre] ?? 0;
      layer.bindTooltip(`<b>${nombre}</b><br>NPS: ${nps}`, {sticky:true, direction:'top'});
      layer.on('click', ()=>{
        // Al hacer clic en una región, marcar solo esa región en el multifiltro
        const panel = document.getElementById(FILTROS.region.panel);
        if (panel){
          panel.querySelectorAll('input').forEach(cb => cb.checked = (cb.value === nombre));
          const btn = document.querySelector(FILTROS.region.toggle);
          if (btn) btn.textContent = nombre + ' ▾';
        }
        cargarDashboard();
      });
      layer.on('add', ()=>{
        const center = layer.getBounds().getCenter();
        L.marker(center, {
          icon: L.divIcon({
            className:'map-label',
            html:`<div style="background:rgba(11,18,32,.85);padding:2px 6px;border-radius:6px;color:#fff;font-size:11px;font-weight:600;white-space:nowrap">${nombre} (${nps})</div>`,
            iconSize:[0,0]
          })
        }).addTo(mapa);
      });
    }
  }).addTo(mapa);
}

function pintarIA(d){
  const s = d.sentimiento || {positivo:0,neutro:0,negativo:0};
  crearChart('chartSentimiento', {
    type:'doughnut',
    data:{ labels:['Positivo','Neutro','Negativo'], datasets:[{
      data:[s.positivo, s.neutro, s.negativo],
      backgroundColor:['#2ecc71','#f5a623','#ff5c5c']
    }]},
    options:{ plugins:{legend:{position:'bottom',labels:{color:'#e7eefc'}}} }
  });
  const tb = document.querySelector('#tablaDolores tbody');
  tb.innerHTML = '';
  if (!d.dolores || !d.dolores.length){
    tb.innerHTML = `<tr><td colspan="4" style="text-align:center;color:#8ea3c7">Aún no hay clasificación IA cargada en esta vista.</td></tr>`;
    return;
  }
  d.dolores.forEach(x=>{
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${x.categoria}</td><td>${x.subcategoria}</td><td>${x.n}</td><td><em>"${x.ejemplo}"</em></td>`;
    tb.appendChild(tr);
  });
  document.getElementById('ia-acc').textContent = (d.ia_meta && d.ia_meta.acc) || '—';
  document.getElementById('ia-kappa').textContent = (d.ia_meta && d.ia_meta.kappa) || '—';
}

/* --- Chat widget --- */
function initChat(){
  const toggle = $('chat-toggle');
  const panel = $('chat-panel');
  const close = $('chat-close');
  const form = $('chat-form');
  const input = $('chat-input');
  const messages = $('chat-messages');

  if (!toggle) return;

  toggle.onclick = ()=> panel.classList.toggle('hidden');
  close.onclick = ()=> panel.classList.add('hidden');

  function addMsg(role, text){
    const div = document.createElement('div');
    div.className = `chat-msg ${role}`;
    div.textContent = text;
    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
    return div;
  }

  form.onsubmit = async (e)=>{
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    addMsg('user', q);
    input.value = '';
    const typing = addMsg('bot typing', 'Analizando datos…');
    try{
      const r = await fetch('/api/chat', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ pregunta: q })
      });
      const d = await r.json();
      typing.remove();
      addMsg('bot', d.respuesta || d.error || 'Sin respuesta');
    }catch(err){
      typing.remove();
      addMsg('bot', '❌ Error consultando el asistente.');
    }
  };
}

document.addEventListener('DOMContentLoaded', async () => {
  await cargarFiltros();
  await cargarDashboard();
  $('fecha-act').textContent = new Date().toLocaleDateString('es-CO');

  $('btn-aplicar').onclick = cargarDashboard;
  $('btn-limpiar').onclick = async ()=>{
    document.querySelectorAll('.multi-panel input:checked').forEach(c => c.checked = false);
    document.querySelectorAll('.multi-toggle').forEach(b => b.textContent = 'Todos ▾');
    await cargarDashboard();
  };
  $('btn-export').onclick = ()=>{
    const qs = qsFiltros();
    window.location.href = '/api/export' + (qs ? '?' + qs : '');
  };

  initChat();
});