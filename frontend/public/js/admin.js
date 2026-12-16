/**
 * Costa College — Panel de Administración
 * Solo accesible para administradores.
 */
const waitAdminAuth = setInterval(() => {
  if (currentUser && userProfile) {
    clearInterval(waitAdminAuth);
    if (userProfile.rol !== 'admin') {
      window.location.href = 'reservas.html';
      return;
    }
    initAdminPanel();
  }
}, 150);

async function initAdminPanel() {
  document.getElementById('dashboardApp').style.display = 'block';
  document.getElementById('userName').textContent = userProfile.nombre || 'Administrador';
  document.getElementById('userRole').textContent = userProfile.rol || 'admin';
  document.getElementById('userAvatar').textContent = (userProfile.nombre || 'A')[0].toUpperCase();

  // Default date filter to today
  const fechaInput = document.getElementById('adminFiltroFecha');
  if (fechaInput) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    fechaInput.value = `${y}-${m}-${d}`;
  }

  // Load dependencias for filter
  try {
    const res = await apiFetch('/config');
    if (res.ok) {
      const cfg = await res.json();
      const depSelect = document.getElementById('adminFiltroDep');
      (cfg.dependencias || []).forEach((dep) => {
        const opt = document.createElement('option');
        opt.value = dep.id;
        opt.textContent = dep.nombre;
        depSelect.appendChild(opt);
      });
    }
  } catch (e) {
    console.warn('No se pudo cargar dependencias:', e);
  }

  setupAdminTabs();
}

function setupAdminTabs() {
  document.querySelectorAll('.admin-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.admin-tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.admin-section').forEach((s) => s.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(tab.dataset.tab).classList.add('active');

      if (tab.dataset.tab === 'tabUsuarios') loadUsers();
    });
  });

  loadUsers();
}

async function loadUsers() {
  try {
    const res = await apiFetch('/admin/usuarios');
    const data = await res.json();
    window.usersData = data.usuarios || [];
    const tbody = document.getElementById('usersBody');
    if (window.usersData.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">No hay usuarios</td></tr>';
      return;
    }
    tbody.innerHTML = window.usersData.map((u) => `
      <tr>
        <td><strong>${u.nombre}</strong></td>
        <td>${u.email}</td>
        <td><span class="badge ${u.rol === 'admin' ? 'badge-warning' : 'badge-info'}">${u.rol}</span></td>
        <td><span class="badge ${u.activo !== false ? 'badge-success' : 'badge-danger'}">${u.activo !== false ? 'Activo' : 'Inactivo'}</span></td>
        <td>
          <button class="btn btn-navy btn-sm" style="margin-right:4px;" onclick="showEditUserModal('${u.uid}')">Editar</button>
          <button class="btn btn-navy btn-sm" style="margin-right:4px;" onclick="showChangePasswordModal('${u.uid}')">Clave</button>
          ${u.uid === currentUser.uid ? '<em class="text-muted text-sm">Tú</em>' :
            (u.activo !== false
              ? `<button class="btn btn-warning btn-sm" onclick="deactivateUser('${u.uid}')">Desactivar</button>`
              : `<button class="btn btn-danger btn-sm" onclick="deleteUserPermanent('${u.uid}')">Borrar</button>`)}
        </td>
      </tr>
    `).join('');
  } catch (e) {
    console.error('Error loading users:', e);
  }
}

function showCreateUserModal() {
  document.getElementById('createUserModal').classList.add('show');
  document.getElementById('createUserForm').onsubmit = async (e) => {
    e.preventDefault();
    const nombre = document.getElementById('newUserName').value;
    const email = document.getElementById('newUserEmail').value;
    const password = document.getElementById('newUserPassword').value;
    const rol = document.getElementById('newUserRole').value;

    try {
      const res = await apiFetch('/admin/usuarios', {
        method: 'POST',
        body: JSON.stringify({ nombre, email, password, rol })
      });
      const data = await res.json();
      if (res.ok) {
        showToast('Usuario creado exitosamente', 'success');
        closeModal('createUserModal');
        document.getElementById('createUserForm').reset();
        loadUsers();
      } else {
        showToast(data.error || 'Error al crear usuario', 'error');
      }
    } catch (e) {
      showToast('Error de conexión', 'error');
    }
  };
}

function showChangePasswordModal(uid) {
  document.getElementById('cpUid').value = uid;
  document.getElementById('changePasswordForm').reset();
  document.getElementById('changePasswordModal').classList.add('show');

  document.getElementById('changePasswordForm').onsubmit = async (e) => {
    e.preventDefault();
    const newPassword = document.getElementById('cpNewPassword').value;
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;

    try {
      const res = await apiFetch(`/admin/usuarios/${uid}`, {
        method: 'PUT',
        body: JSON.stringify({ password: newPassword })
      });
      const data = await res.json();
      if (res.ok) {
        showToast('Contraseña actualizada exitosamente', 'success');
        closeModal('changePasswordModal');
      } else {
        showToast(data.error || 'Error al actualizar contraseña', 'error');
      }
    } catch (err) {
      showToast('Error de conexión', 'error');
    }
    btn.disabled = false;
  };
}

function showEditUserModal(uid) {
  const user = window.usersData.find((u) => u.uid === uid);
  if (!user) return;

  document.getElementById('editUid').value = uid;
  document.getElementById('editUserName').value = user.nombre;
  document.getElementById('editUserEmail').value = user.email;
  document.getElementById('editUserRole').value = user.rol;
  document.getElementById('editUserStatus').value = user.activo !== false ? 'true' : 'false';

  document.getElementById('editUserModal').classList.add('show');

  document.getElementById('editUserForm').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;

    const payload = {
      nombre: document.getElementById('editUserName').value,
      email: document.getElementById('editUserEmail').value,
      rol: document.getElementById('editUserRole').value,
      activo: document.getElementById('editUserStatus').value === 'true'
    };

    try {
      const res = await apiFetch(`/admin/usuarios/${uid}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok) {
        showToast('Usuario actualizado exitosamente', 'success');
        closeModal('editUserModal');
        loadUsers();
      } else {
        showToast(data.error || 'Error al actualizar usuario', 'error');
      }
    } catch (err) {
      showToast('Error de conexión', 'error');
    }
    btn.disabled = false;
  };
}

function closeModal(id) {
  document.getElementById(id).classList.remove('show');
}

async function deactivateUser(uid) {
  if (!confirm('¿Desactivar este usuario?')) return;
  try {
    const res = await apiFetch(`/admin/usuarios/${uid}`, { method: 'DELETE' });
    if (res.ok) { showToast('Usuario desactivado', 'success'); loadUsers(); }
    else { const d = await res.json(); showToast(d.error, 'error'); }
  } catch (e) { showToast('Error de conexión', 'error'); }
}

async function deleteUserPermanent(uid) {
  if (!confirm('¿Está seguro de eliminar este usuario PERMANENTEMENTE? Esta acción no se puede deshacer.')) return;
  try {
    const res = await apiFetch(`/admin/usuarios/${uid}/permanente`, { method: 'DELETE' });
    if (res.ok) { showToast('Usuario eliminado', 'success'); loadUsers(); }
    else { const d = await res.json(); showToast(d.error, 'error'); }
  } catch (e) { showToast('Error de conexión', 'error'); }
}

async function loadAllReservations() {
  const fecha = document.getElementById('adminFiltroFecha').value;
  const depId = document.getElementById('adminFiltroDep').value;
  if (!fecha) { showToast('Seleccione una fecha', 'warning'); return; }

  try {
    let url = `/reservas/todas?fecha_inicio=${fecha}&fecha_fin=${fecha}`;
    if (depId) url += `&dependencia_id=${depId}`;
    const res = await apiFetch(url);
    const data = await res.json();
    const tbody = document.getElementById('allReservasBody');

    if (!data.reservas || data.reservas.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted">No hay reservas para esta fecha</td></tr>';
      return;
    }

    tbody.innerHTML = data.reservas.map((r) => `
      <tr>
        <td>${r.fecha}</td>
        <td>${r.dependencia_nombre || r.dependencia_id}</td>
        <td>B${r.bloque}</td>
        <td>${r.bloque_horario}</td>
        <td>${r.profesor_nombre}</td>
        <td>${r.curso}</td>
        <td>${r.asignatura}</td>
        <td>${r.actividad}</td>
        <td><button class="btn btn-danger btn-sm" onclick="adminDeleteReservation('${r.id}')">Eliminar</button></td>
      </tr>
    `).join('');
  } catch (e) { showToast('Error cargando reservas', 'error'); }
}

async function adminDeleteReservation(id) {
  if (!confirm('¿Eliminar esta reserva?')) return;
  try {
    const res = await apiFetch(`/admin/reservas/${id}`, { method: 'DELETE' });
    if (res.ok) { showToast('Reserva eliminada', 'success'); loadAllReservations(); }
  } catch (e) { showToast('Error', 'error'); }
}

async function runManualCleanup() {
  if (!confirm('¿Ejecutar limpieza de reservas pasadas?')) return;
  try {
    const res = await apiFetch('/admin/limpieza', { method: 'POST' });
    const data = await res.json();
    showToast(data.mensaje || `${data.eliminados} registros eliminados`, 'success');
  } catch (e) { showToast('Error', 'error'); }
}

document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('show');
  }
});
