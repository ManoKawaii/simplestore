document.addEventListener('DOMContentLoaded', async () => {
    const grid = document.getElementById('productsGrid');

    try {
        const products = await loadProducts();
        let category = 'all';

        const render = () => {
            const favorites = getFavorites();

            const visible = products.filter(p =>
                category === 'all' ||
                (category === 'favorites'
                    ? favorites.includes(p.id)
                    : p.category === category)
            );

            grid.innerHTML = visible.length
                ? visible.map(productCard).join('')
                : '<p class="empty-state">У цій категорії поки немає товарів.</p>';

            attachProductActions(products, grid);

            const count = document.getElementById('favoritesCount');

            if (count) {
                count.textContent = favorites.length;
            }
        };

        document.querySelectorAll('[data-category]').forEach(btn => {
            btn.addEventListener('click', () => {
                category = btn.dataset.category;

                document.querySelectorAll('[data-category]').forEach(b => {
                    b.classList.toggle('active', b === btn);
                });

                render();
            });
        });

        render();
    } catch (error) {
        grid.innerHTML = '<p class="empty-state">Не вдалося завантажити товари. Запусти сайт через Live Server.</p>';
        console.error(error);
    }
});