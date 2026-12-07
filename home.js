document.addEventListener('DOMContentLoaded', async () => {
    const grid = document.getElementById('featuredProducts');

    try {
        const products = await loadProducts();
        const featured = products.slice(0, 4);

        grid.innerHTML = featured.map(productCard).join('');

        attachProductActions(products, grid);

    } catch (error) {
        grid.innerHTML = `
            <p class="empty-state">
                Не вдалося завантажити товари. Запусти сайт через Live Server.
            </p>
        `;

        console.error(error);
    }
});