import { pool } from '../config/bd.js';

// GET /api/productos
export const getProductos = async (req, res) => {
    try {
        const { id_categoria, estado } = req.query;
        let where = ['p.estado != 2'];
        let params = [];
        let i = 1;

        if (id_categoria && id_categoria !== 'todos') {
            where.push(`p.id_categoria = $${i++}`);
            params.push(Number(id_categoria));
        }
        if (estado && estado !== 'todos') {
            where.push(`p.estado = $${i++}`);
            params.push(Number(estado));
        }

        const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';

        const result = await pool.query(`
            SELECT
                p.id_producto, p.nombre, p.descripcion,
                p.precio_venta, p.precio_costo,
                p.stock_actual, p.stock_minimo, p.unidad,
                p.estado, p.created_at,
                c.id_categoria, c.nombre AS categoria
            FROM producto p
            JOIN categoria_producto c ON c.id_categoria = p.id_categoria
            ${whereClause}
            ORDER BY p.created_at DESC
        `, params);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Error al obtener productos' });
    }
};

// GET /api/productos/stats
export const getProductosStats = async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                COUNT(*) FILTER (WHERE estado = 1) AS activos,
                COUNT(*) FILTER (WHERE estado = 0) AS inactivos,
                COUNT(*) FILTER (WHERE stock_actual <= stock_minimo AND estado = 1) AS stock_bajo
            FROM producto
            WHERE estado != 2
        `);
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Error al obtener estadísticas' });
    }
};

// POST /api/productos
export const createProducto = async (req, res) => {
    const {
        id_categoria, nombre, descripcion,
        precio_venta, precio_costo,
        stock_actual, stock_minimo, unidad
    } = req.body;

    if (!id_categoria || !nombre || !precio_venta)
        return res.status(400).json({ message: 'Categoría, nombre y precio de venta son requeridos' });

    try {
        const result = await pool.query(
            `INSERT INTO producto
             (id_categoria, nombre, descripcion, precio_venta, precio_costo,
              stock_actual, stock_minimo, unidad, creado_por)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
            [
                id_categoria, nombre.trim(), descripcion || null,
                Number(precio_venta), precio_costo ? Number(precio_costo) : null,
                Number(stock_actual ?? 0), Number(stock_minimo ?? 3),
                unidad?.trim() || 'unidad', req.usuario.id
            ]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Error al crear producto' });
    }
};

// PUT /api/productos/:id
export const updateProducto = async (req, res) => {
    const { id } = req.params;
    const {
        id_categoria, nombre, descripcion,
        precio_venta, precio_costo,
        stock_actual, stock_minimo, unidad, estado
    } = req.body;

    if (!nombre || !precio_venta)
        return res.status(400).json({ message: 'Nombre y precio de venta son requeridos' });

    try {
        const result = await pool.query(
            `UPDATE producto SET
             id_categoria=$1, nombre=$2, descripcion=$3,
             precio_venta=$4, precio_costo=$5,
             stock_actual=$6, stock_minimo=$7, unidad=$8, estado=$9
             WHERE id_producto=$10 AND estado != 2 RETURNING *`,
            [
                id_categoria, nombre.trim(), descripcion || null,
                Number(precio_venta), precio_costo ? Number(precio_costo) : null,
                Number(stock_actual ?? 0), Number(stock_minimo ?? 3),
                unidad?.trim() || 'unidad', estado ?? 1, id
            ]
        );
        if (result.rowCount === 0) return res.status(404).json({ message: 'Producto no encontrado' });
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Error al actualizar producto' });
    }
};

// DELETE /api/productos/:id (soft delete: estado=2)
export const deleteProducto = async (req, res) => {
    const { id } = req.params;
    try {
        const result = await pool.query(
            `UPDATE producto SET estado=2, eliminado_por=$1
             WHERE id_producto=$2 AND estado != 2 RETURNING id_producto`,
            [req.usuario.id, id]
        );
        if (result.rowCount === 0) return res.status(404).json({ message: 'Producto no encontrado' });
        res.json({ message: 'Producto eliminado' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Error al eliminar producto' });
    }
};
