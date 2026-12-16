/**
 * Controlador de Inventario Tecnológico
 * Gestiona los 4 apartados: Chromebooks, Sala de Computación, Salas y General.
 * Solo accesible por administradores (Director / Admin).
 */
const seedData = require('../data/inventario_seed.json');

const CATEGORIAS_VALIDAS = ['chromebooks', 'computacion', 'salas', 'general'];

module.exports = function createInventarioController(db, isMock) {
  const inventarioCol = db.collection('inventario');
  let seedPromise = null;

  /**
   * Si la colección está vacía, carga automáticamente los datos iniciales del Excel.
   */
  async function ensureSeeded() {
    if (seedPromise) return seedPromise;

    seedPromise = (async () => {
      const snap = await inventarioCol.get();
      if (!snap.empty) return;

      console.log(`[Inventario] Colección vacía. Cargando ${seedData.length} activos iniciales...`);
      const now = new Date().toISOString();

      if (isMock || typeof db.batch !== 'function') {
        for (let i = 0; i < seedData.length; i++) {
          const item = seedData[i];
          await inventarioCol.doc(`inv_${i + 1}`).set({
            ...item,
            orden: i + 1,
            createdAt: now,
            updatedAt: now,
          });
        }
      } else {
        // Firestore batch (máx 500 operaciones por batch)
        const BATCH_SIZE = 400;
        for (let start = 0; start < seedData.length; start += BATCH_SIZE) {
          const batch = db.batch();
          const slice = seedData.slice(start, start + BATCH_SIZE);
          slice.forEach((item, idx) => {
            const orden = start + idx + 1;
            const ref = inventarioCol.doc(`inv_${orden}`);
            batch.set(ref, {
              ...item,
              orden,
              createdAt: now,
              updatedAt: now,
            });
          });
          await batch.commit();
        }
      }
      console.log('[Inventario] Carga inicial completada.');
    })();

    try {
      await seedPromise;
    } finally {
      seedPromise = null;
    }
  }

  function calcularResumen(items) {
    const porCategoria = {
      chromebooks: { total: 0, operativos: 0, problemas: 0 },
      computacion: { total: 0, operativos: 0, problemas: 0 },
      salas: { total: 0, operativos: 0, problemas: 0 },
      general: { total: 0, operativos: 0, problemas: 0 },
    };

    let total = 0;
    let operativos = 0;
    let problemas = 0;

    for (const item of items) {
      total++;
      const cat = porCategoria[item.categoria];
      const estado = (item.estado || 'OPERATIVO').toUpperCase();
      const esProblema = estado.includes('PROB') || estado.includes('BAJA') || estado.includes('REV');

      if (esProblema) {
        problemas++;
      } else {
        operativos++;
      }

      if (cat) {
        cat.total++;
        if (esProblema) cat.problemas++;
        else cat.operativos++;
      }
    }

    return { total, operativos, problemas, porCategoria };
  }

  return {
    /**
     * GET /api/inventario
     * Lista activos (opcionalmente filtrados por ?categoria=...) y entrega resumen.
     */
    async listar(req, res) {
      try {
        await ensureSeeded();

        const snap = await inventarioCol.get();
        const allItems = snap.docs
          .map((doc) => ({ id: doc.id, ...doc.data() }))
          .sort((a, b) => (a.orden || 999999) - (b.orden || 999999));

        const resumen = calcularResumen(allItems);
        const { categoria } = req.query;

        const items = categoria && CATEGORIAS_VALIDAS.includes(categoria)
          ? allItems.filter((i) => i.categoria === categoria)
          : allItems;

        res.json({ items, resumen });
      } catch (error) {
        console.error('[Inventario] Error listando:', error);
        res.status(500).json({ error: 'Error al obtener el inventario' });
      }
    },

    /**
     * POST /api/inventario
     * Agrega un nuevo activo al inventario.
     */
    async crear(req, res) {
      try {
        const data = req.body || {};
        if (!data.categoria || !CATEGORIAS_VALIDAS.includes(data.categoria)) {
          return res.status(400).json({ error: 'Categoría inválida.' });
        }
        if (!data.activo || !String(data.activo).trim()) {
          return res.status(400).json({ error: 'El nombre del activo es obligatorio.' });
        }

        const now = new Date().toISOString();
        const nuevo = {
          ...data,
          activo: String(data.activo).trim(),
          estado: (data.estado || 'OPERATIVO').toUpperCase(),
          orden: Date.now(),
          createdAt: now,
          updatedAt: now,
          updatedBy: req.user.email,
        };

        const ref = await inventarioCol.add(nuevo);
        res.status(201).json({ id: ref.id, ...nuevo });
      } catch (error) {
        console.error('[Inventario] Error creando:', error);
        res.status(500).json({ error: 'Error al crear el activo' });
      }
    },

    /**
     * PUT /api/inventario/:id
     * Actualiza un activo existente.
     */
    async actualizar(req, res) {
      try {
        const { id } = req.params;
        const docRef = inventarioCol.doc(id);
        const doc = await docRef.get();

        if (!doc.exists) {
          return res.status(404).json({ error: 'Activo no encontrado.' });
        }

        const updates = { ...req.body };
        delete updates.id;
        delete updates.createdAt;
        if (updates.estado) {
          updates.estado = String(updates.estado).toUpperCase();
        }
        updates.updatedAt = new Date().toISOString();
        updates.updatedBy = req.user.email;

        await docRef.update(updates);
        const updated = await docRef.get();
        res.json({ id: updated.id, ...updated.data() });
      } catch (error) {
        console.error('[Inventario] Error actualizando:', error);
        res.status(500).json({ error: 'Error al actualizar el activo' });
      }
    },

    /**
     * DELETE /api/inventario/:id
     * Elimina un activo del inventario.
     */
    async eliminar(req, res) {
      try {
        const { id } = req.params;
        const docRef = inventarioCol.doc(id);
        const doc = await docRef.get();

        if (!doc.exists) {
          return res.status(404).json({ error: 'Activo no encontrado.' });
        }

        await docRef.delete();
        res.json({ message: 'Activo eliminado correctamente.' });
      } catch (error) {
        console.error('[Inventario] Error eliminando:', error);
        res.status(500).json({ error: 'Error al eliminar el activo' });
      }
    },
  };
};
