/**
 * Costa College — Módulo de Inventario Tecnológico
 * Solo accesible para administradores / dirección.
 */
let allItems = [];
let activeCategory = 'chromebooks';

const SUBCATEGORIAS = {
  chromebooks: ['Básica', 'Media', 'Nuevos'],
  computacion: ['Laboratorio'],
  salas: ['Salas de Clases'],
  general: ['Notebooks', 'Otros Activos'],
};

const waitAuth = setInterval(() => {
  if (currentUser && userProfile) {
    clearInterval(waitAuth);
    if (userProfile.rol !== 'admin') {
      window.location.href = 'reservas.html';
      return;
    }
    initInventario();
  }
}, 150);

async function initInventario() {
  document.getElementById('dashboardApp').style.display = 'block';
  document.getElementById('userName').textContent = userProfile.nombre || 'Administrador';
  document.getElementById('userRole').textContent = userProfile.rol || 'admin';
  document.getElementById('userAvatar').textContent = (userProfile.nombre || 'A')[0].toUpperCase();

  // Tabs
  document.querySelectorAll('.inv-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.inv-tab').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeCategory = btn.dataset.cat;
      updateSubFilterOptions();
      renderTable();
    });
  });

  // Filters
  document.getElementById('invSearch').addEventListener('input', renderTable);
  document.getElementById('invSubFilter').addEventListener('change', renderTable);
  document.getElementById('invEstadoFilter').addEventListener('change', renderTable);

  // Add button & Form submit
  document.getElementById('btnAddItem').addEventListener('click', () => openInvModal());
  document.getElementById('invForm').addEventListener('submit', handleSaveItem);

  await loadInventario();
}

async function loadInventario() {
  try {
    const res = await apiFetch('/inventario');
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || 'Error cargando inventario', 'error');
      return;
    }
    const data = await res.json();
    allItems = data.items || [];
    updateStats(data.resumen);
    updateSubFilterOptions();
    renderTable();
  } catch (error) {
    console.error('[Inventario]', error);
    showToast('Error de conexión con el servidor', 'error');
  }
}

function updateStats(resumen) {
  if (!resumen) return;
  document.getElementById('statTotal').textContent = resumen.total || 0;
  document.getElementById('statOperativos').textContent = resumen.operativos || 0;
  document.getElementById('statProblemas').textContent = resumen.problemas || 0;
  document.getElementById('statChromebooks').textContent = resumen.porCategoria?.chromebooks?.total || 0;

  for (const cat of ['chromebooks', 'computacion', 'salas', 'general']) {
    const el = document.getElementById(`count-${cat}`);
    if (el) el.textContent = resumen.porCategoria?.[cat]?.total || 0;
  }
}

function updateSubFilterOptions() {
  const select = document.getElementById('invSubFilter');
  const subs = SUBCATEGORIAS[activeCategory] || [];
  select.innerHTML = '<option value="">Todos los subgrupos</option>' +
    subs.map((s) => `<option value="${s}">${s}</option>`).join('');
  select.style.display = subs.length > 1 ? 'block' : 'none';
}

function renderEstadoBadge(estado) {
  const est = (estado || 'OPERATIVO').toUpperCase();
  if (est.includes('PROB') || est.includes('BAJA')) {
    return `<span class="status-pill status-warn">${est}</span>`;
  }
  if (est.includes('REV')) {
    return `<span class="status-pill status-info">${est}</span>`;
  }
  return `<span class="status-pill status-ok">${est}</span>`;
}

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderTable() {
  const search = document.getElementById('invSearch').value.trim().toLowerCase();
  const sub = document.getElementById('invSubFilter').value;
  const estFilter = document.getElementById('invEstadoFilter').value;

  const filtered = allItems.filter((item) => {
    if (item.categoria !== activeCategory) return false;
    if (sub && item.subcategoria !== sub) return false;
    if (estFilter && (item.estado || '').toUpperCase() !== estFilter) return false;
    if (search) {
      const hay = Object.values(item).join(' ').toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const thead = document.getElementById('invTableHead');
  const tbody = document.getElementById('invTableBody');
  const emptyEl = document.getElementById('invEmpty');

  if (activeCategory === 'chromebooks') {
    thead.innerHTML = `<tr>
      <th>Grupo</th><th>Estado</th><th>Marca / Modelo</th><th>N° Serie</th><th>Carro / Ubicación</th><th>Observaciones</th><th>Acciones</th>
    </tr>`;
    tbody.innerHTML = filtered.map((item) => `<tr>
      <td><strong>${esc(item.subcategoria)}</strong></td>
      <td>${renderEstadoBadge(item.estado)}</td>
      <td>${esc(item.marca)} ${esc(item.modelo)}</td>
      <td><code>${esc(item.serie || '-')}</code></td>
      <td>${esc(item.ubicacion || '-')}</td>
      <td>${esc(item.observaciones || item.solucion || '-')}</td>
      <td>${actionButtons(item.id)}</td>
    </tr>`).join('');
  } else if (activeCategory === 'computacion') {
    thead.innerHTML = `<tr>
      <th>Equipo</th><th>Estado</th><th>Procesador</th><th>Placa Base</th><th>RAM</th><th>Almacenamiento</th><th>S.O.</th><th>Obs.</th><th>Acciones</th>
    </tr>`;
    tbody.innerHTML = filtered.map((item) => `<tr>
      <td><strong>${esc(item.activo)}</strong></td>
      <td>${renderEstadoBadge(item.estado)}</td>
      <td>${esc(item.procesador || '-')}</td>
      <td>${esc(item.placa || '-')}</td>
      <td>${esc(item.ram || '-')}</td>
      <td>${esc(item.almacenamiento || '-')}</td>
      <td>${esc(item.so || '-')}</td>
      <td>${esc(item.observaciones || '-')}</td>
      <td>${actionButtons(item.id)}</td>
    </tr>`).join('');
  } else if (activeCategory === 'salas') {
    thead.innerHTML = `<tr>
      <th>Sala</th><th>Estado</th><th>Proyector</th><th>Ctrl Proy.</th><th>Televisor</th><th>Ctrl TV</th><th>Parlante</th><th>USB</th><th>Observaciones</th><th>Acciones</th>
    </tr>`;
    tbody.innerHTML = filtered.map((item) => `<tr>
      <td><strong>${esc(item.sala || item.activo)}</strong></td>
      <td>${renderEstadoBadge(item.estado)}</td>
      <td>${esc(item.proyector || '-')}</td>
      <td>${esc(item.controlProyector || '-')}</td>
      <td>${esc(item.televisor || '-')}</td>
      <td>${esc(item.controlTv || '-')}</td>
      <td>${esc(item.parlante || '-')}</td>
      <td>${esc(item.usbParlante || '-')}</td>
      <td>${esc(item.observaciones || '-')}</td>
      <td>${actionButtons(item.id)}</td>
    </tr>`).join('');
  } else {
    thead.innerHTML = `<tr>
      <th>Tipo</th><th>Activo</th><th>Estado</th><th>Asignación / Cargo</th><th>Marca / Modelo / Serie</th><th>Cant.</th><th>Observaciones</th><th>Acciones</th>
    </tr>`;
    tbody.innerHTML = filtered.map((item) => `<tr>
      <td><strong>${esc(item.subcategoria)}</strong></td>
      <td>${esc(item.activo)}</td>
      <td>${renderEstadoBadge(item.estado)}</td>
      <td>${esc(item.asignacion || '-')} ${item.cargo ? `<small style="color:#64748b">(${esc(item.cargo)})</small>` : ''}</td>
      <td>${esc(item.marca || '')} ${esc(item.modelo || '')} ${item.serie ? `<code>${esc(item.serie)}</code>` : ''}</td>
      <td>${esc(item.cantidad || '1')}</td>
      <td>${esc(item.observaciones || '-')}</td>
      <td>${actionButtons(item.id)}</td>
    </tr>`).join('');
  }

  emptyEl.classList.toggle('hidden', filtered.length > 0);
}

function actionButtons(id) {
  return `<div class="inv-actions">
    <button class="btn-xs" onclick="openInvModal('${id}')">Editar</button>
    <button class="btn-xs danger" onclick="deleteInvItem('${id}')">Eliminar</button>
  </div>`;
}

function fieldHtml(name, label, value = '', type = 'text', options = []) {
  if (type === 'select') {
    return `<div class="form-group">
      <label class="form-label" for="f_${name}">${label}</label>
      <select id="f_${name}" name="${name}" class="form-input">
        ${options.map((o) => `<option value="${esc(o)}" ${o === value ? 'selected' : ''}>${esc(o)}</option>`).join('')}
      </select>
    </div>`;
  }
  return `<div class="form-group">
    <label class="form-label" for="f_${name}">${label}</label>
    <input id="f_${name}" name="${name}" type="${type}" class="form-input" value="${esc(value)}">
  </div>`;
}

function openInvModal(id = null) {
  const item = id ? allItems.find((i) => i.id === id) : null;
  const cat = item ? item.categoria : activeCategory;
  document.getElementById('invItemId').value = item ? item.id : '';
  document.getElementById('invModalTitle').textContent = item ? 'Editar Activo' : 'Agregar Nuevo Activo';

  const subs = SUBCATEGORIAS[cat] || ['General'];
  const estados = ['OPERATIVO', 'PROBLEMAS', 'EN REVISIÓN', 'DE BAJA'];
  let html = fieldHtml('subcategoria', 'Subgrupo', item?.subcategoria || subs[0], 'select', subs) +
    fieldHtml('activo', 'Activo / Nombre', item?.activo || (cat === 'chromebooks' ? 'Chromebook' : '')) +
    fieldHtml('estado', 'Estado', (item?.estado || 'OPERATIVO').toUpperCase(), 'select', estados);

  if (cat === 'chromebooks') {
    html += fieldHtml('marca', 'Marca', item?.marca || '') +
      fieldHtml('modelo', 'Modelo', item?.modelo || '') +
      fieldHtml('serie', 'N° Serie', item?.serie || '') +
      fieldHtml('ubicacion', 'Carro / Ubicación', item?.ubicacion || '');
  } else if (cat === 'computacion') {
    html += fieldHtml('procesador', 'Procesador', item?.procesador || '') +
      fieldHtml('placa', 'Placa Base', item?.placa || '') +
      fieldHtml('ram', 'Memoria RAM', item?.ram || '') +
      fieldHtml('almacenamiento', 'Almacenamiento', item?.almacenamiento || '') +
      fieldHtml('so', 'Sistema Operativo', item?.so || '');
  } else if (cat === 'salas') {
    html += fieldHtml('sala', 'Sala', item?.sala || '') +
      fieldHtml('proyector', 'Proyector', item?.proyector || '') +
      fieldHtml('controlProyector', 'Control Proyector', item?.controlProyector || '') +
      fieldHtml('televisor', 'Televisor', item?.televisor || '') +
      fieldHtml('controlTv', 'Control TV', item?.controlTv || '') +
      fieldHtml('parlante', 'Parlante', item?.parlante || '') +
      fieldHtml('usbParlante', 'USB Parlante', item?.usbParlante || '');
  } else {
    html += fieldHtml('asignacion', 'Asignación', item?.asignacion || '') +
      fieldHtml('cargo', 'Cargo', item?.cargo || '') +
      fieldHtml('marca', 'Marca', item?.marca || '') +
      fieldHtml('modelo', 'Modelo', item?.modelo || '') +
      fieldHtml('serie', 'N° Serie', item?.serie || '') +
      fieldHtml('cantidad', 'Cantidad', item?.cantidad || '1');
  }

  html += fieldHtml('observaciones', 'Observaciones', item?.observaciones || '');
  document.getElementById('invFormFields').innerHTML = html;
  document.getElementById('invModal').classList.add('show');
}

function closeInvModal() {
  document.getElementById('invModal').classList.remove('show');
}

async function handleSaveItem(e) {
  e.preventDefault();
  const id = document.getElementById('invItemId').value;
  const formData = new FormData(e.target);
  const payload = Object.fromEntries(formData.entries());
  const existing = id ? allItems.find((i) => i.id === id) : null;
  payload.categoria = existing ? existing.categoria : activeCategory;

  try {
    const res = await apiFetch(id ? `/inventario/${id}` : '/inventario', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || 'No se pudo guardar', 'error');
      return;
    }

    showToast(id ? 'Activo actualizado' : 'Activo agregado', 'success');
    closeInvModal();
    await loadInventario();
  } catch (error) {
    showToast('Error de red al guardar', 'error');
  }
}

async function deleteInvItem(id) {
  if (!confirm('¿Eliminar este activo del inventario?')) return;
  try {
    const res = await apiFetch(`/inventario/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      showToast('No se pudo eliminar el activo', 'error');
      return;
    }
    showToast('Activo eliminado', 'info');
    await loadInventario();
  } catch (error) {
    showToast('Error de red al eliminar', 'error');
  }
}
