const SESSION_KEY = 'simpleStoreSupabaseSession';
const money = value =>
    new Intl.NumberFormat('uk-UA').format(value) + ' ₴';

const getCart = () =>
    JSON.parse(localStorage.getItem('simpleStoreCart') || '[]');

const saveCart = cart => {
    localStorage.setItem('simpleStoreCart', JSON.stringify(cart));
    updateCartUI();
};

const getFavorites = () =>
    JSON.parse(localStorage.getItem('simpleStoreFavorites') || '[]');

const showToast = message => {
    const el = document.getElementById('toast');

    if (!el) return;

    el.textContent = message;
    el.classList.add('show');

    setTimeout(() => el.classList.remove('show'), 2200);
};

document.addEventListener('DOMContentLoaded', () => {
    const path = location.pathname.split('/').pop() || 'index.html';
    const links = [
        ['index.html', 'Головна'],
        ['catalog.html', 'Каталог'],
        ['about.html', 'Про нас'],
        ['services.html', 'Що пропонуємо'],
        ['contacts.html', 'Контакти']
    ];

    document.getElementById('site-header').innerHTML = `
        <header class="site-header">
            <div class="container header-inner">
                <a class="logo" href="index.html">Simple<span>Store</span></a>
                <nav class="navigation" id="mainNavigation">
                    ${links.map(([url, label]) => `<a href="${url}" class="${path === url ? 'active' : ''}">${label}</a>`).join('')}
                </nav>
                <div class="header-actions">
                    <button class="account-button" id="openAuth"><span id="accountButtonText">Увійти</span></button>
                    <button id="openCart">Кошик <span class="cart-count" id="cartCount">0</span></button>
                    <button class="menu-toggle" id="menuToggle" aria-label="Відкрити меню">☰</button>
                </div>
            </div>
        </header>`;

    document.getElementById('site-footer').innerHTML = `
        <footer class="site-footer"><div class="container">
            <div class="footer-main">
                <div class="footer-brand"><a class="logo" href="index.html">Simple<span>Store</span></a><p>Технології для роботи, навчання та розваг.</p></div>
                <nav class="footer-links">${links.slice(1).map(([url, label]) => `<a href="${url}">${label}</a>`).join('')}</nav>
            </div>
            <div class="footer-bottom"><span>© 2026 SimpleStore. Усі права захищені.</span><span>Зроблено з увагою до деталей.</span></div>
        </div></footer>`;

    document.getElementById('site-modals').innerHTML = `
        <div class="cart-overlay" id="cartOverlay"></div>
        <aside class="cart-panel" id="cartPanel">
            <div class="cart-head"><div><p class="eyebrow">ТВОЇ ПОКУПКИ</p><h2>Кошик</h2></div><button id="closeCart" aria-label="Закрити">×</button></div>
            <div class="cart-items" id="cartItems"></div>
            <div class="cart-total"><span>Разом:</span><b id="cartTotal">0 ₴</b></div>
            <button class="btn checkout-button" id="checkoutButton">Оформити замовлення</button>
        </aside>
        <div class="auth-modal" id="authModal">
            <section class="auth-box">
                <button class="close-auth" id="closeAuth" aria-label="Закрити">×</button>
                <a class="logo" href="index.html">Simple<span>Store</span></a>
                <p class="eyebrow">ОСОБИСТИЙ ПРОФІЛЬ</p>
                <h2>Вхід / Реєстрація</h2>
                <form id="authForm">
                    <div id="signupFields" hidden>
                        <label for="authUsername">Ім'я</label>
                        <input id="authUsername" minlength="2" autocomplete="name" placeholder="Наприклад, Андрій">
                    </div>
                    <label for="authEmail">Електронна пошта</label>
                    <input id="authEmail" type="email" autocomplete="email" required placeholder="name@example.com">
                    <label for="authPassword">Пароль</label>
                    <input id="authPassword" type="password" minlength="8" autocomplete="current-password" required placeholder="Щонайменше 8 символів">
                    <button class="btn" id="authSubmit" type="submit">Увійти</button>
                    <p id="authMessage" role="status"></p>
                </form>
                <div id="authLoggedIn" hidden>
                    <p id="authUserInfo"></p>
                    <button class="btn btn-outline" id="authSignOut" type="button">Вийти</button>
                </div>
                <button class="text-link" id="authModeToggle" type="button">Немає акаунта? Зареєструватися</button>
                <small>Акаунт зберігається у Supabase.</small>
            </section>
        </div>
        <div class="toast" id="toast" role="status"></div>`;

    let authMode = 'signin';
    const authModal = document.getElementById('authModal');
    const authForm = document.getElementById('authForm');
    const authMessage = document.getElementById('authMessage');

    const currentSession = () => {
        try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }
        catch { return null; }
    };

    const setAuthMessage = (message, isError = false) => {
        authMessage.textContent = message;
        authMessage.classList.toggle('error', isError);
    };

    const showAuthState = () => {
        const session = currentSession();
        const loggedIn = Boolean(session?.access_token && session?.user);
        document.getElementById('accountButtonText').textContent = loggedIn
            ? (session.user.user_metadata?.display_name || session.user.email)
            : 'Увійти';
        authForm.hidden = loggedIn;
        document.getElementById('authLoggedIn').hidden = !loggedIn;
        document.getElementById('authModeToggle').hidden = loggedIn;
        document.getElementById('authUserInfo').textContent = loggedIn
            ? `Ви увійшли як ${session.user.email}`
            : '';
        document.getElementById('signupFields').hidden = authMode !== 'signup';
        document.getElementById('authPassword').autocomplete = authMode === 'signup' ? 'new-password' : 'current-password';
        document.getElementById('authSubmit').textContent = authMode === 'signup' ? 'Зареєструватися' : 'Увійти';
        document.getElementById('authModeToggle').textContent = authMode === 'signup'
            ? 'Вже маєш акаунт? Увійти'
            : 'Немає акаунта? Зареєструватися';
    };

    document.getElementById('menuToggle').addEventListener('click', () => {
        document.getElementById('mainNavigation').classList.toggle('open');
    });
    document.getElementById('openCart').addEventListener('click', toggleCart);
    document.getElementById('closeCart').addEventListener('click', toggleCart);
    document.getElementById('cartOverlay').addEventListener('click', toggleCart);
    document.getElementById('openAuth').addEventListener('click', () => {
        setAuthMessage('');
        showAuthState();
        authModal.classList.add('show');
    });
    document.getElementById('closeAuth').addEventListener('click', () => authModal.classList.remove('show'));
    document.getElementById('authModeToggle').addEventListener('click', () => {
        authMode = authMode === 'signin' ? 'signup' : 'signin';
        setAuthMessage('');
        showAuthState();
    });

    authForm.addEventListener('submit', async event => {
        event.preventDefault();
        const email = document.getElementById('authEmail').value.trim();
        const password = document.getElementById('authPassword').value;
        const name = document.getElementById('authUsername').value.trim();
        const submit = document.getElementById('authSubmit');
        submit.disabled = true;
        setAuthMessage(authMode === 'signup' ? 'Створюємо акаунт…' : 'Входимо…');

        try {
            const data = authMode === 'signup'
                ? await supabaseRequest('/api/auth/signup', {
                    method: 'POST',
                    body: { email, password, data: { display_name: name } }
                })
                : await supabaseRequest('/api/auth/signin', {
                    method: 'POST',
                    body: { email, password }
                });
            const session = data.session || data;

            if (!session.access_token) {
                authMode = 'signin';
                showAuthState();
                setAuthMessage('Перевір пошту й підтвердь адресу, а потім увійди.');
                return;
            }

            localStorage.setItem(SESSION_KEY, JSON.stringify({
                access_token: session.access_token,
                refresh_token: session.refresh_token,
                expires_at: Date.now() + Number(session.expires_in || 3600) * 1000,
                user: session.user || data.user
            }));
            showAuthState();
            setAuthMessage('Вхід виконано.');
        } catch (error) {
            setAuthMessage(error.message || 'Не вдалося увійти. Перевір дані та спробуй ще раз.', true);
        } finally {
            submit.disabled = false;
        }
    });

    document.getElementById('authSignOut').addEventListener('click', async () => {
        const session = currentSession();
        try {
            if (session?.access_token) {
                await supabaseRequest('/api/auth/signout', { method: 'POST', accessToken: session.access_token });
            }
        } catch (error) {
            console.warn('Supabase sign-out request failed:', error);
        } finally {
            localStorage.removeItem(SESSION_KEY);
            setAuthMessage('Ви вийшли з акаунта.');
            showAuthState();
        }
    });

    document.getElementById('checkoutButton').addEventListener('click', checkout);
    showAuthState();
    updateCartUI();
});

async function supabaseRequest(path, { method = 'GET', body, accessToken } = {}) {
    const response = await fetch(path, {
        method,
        headers: {
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const responseText = await response.text();
    let data = null;
    try { data = responseText ? JSON.parse(responseText) : null; }
    catch { data = { message: responseText }; }

    if (!response.ok) {
        throw new Error(data?.msg || data?.message || data?.error_description || data?.error || 'Request failed.');
    }
    return data;
}
async function getValidSession() {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (!session?.access_token) return null;
    if (session.expires_at > Date.now() + 30000) return session;
    if (!session.refresh_token) {
        localStorage.removeItem(SESSION_KEY);
        return null;
    }

    try {
        const refreshed = await supabaseRequest('/api/auth/refresh', {
            method: 'POST',
            body: { refresh_token: session.refresh_token }
        });
        const nextSession = {
            access_token: refreshed.access_token,
            refresh_token: refreshed.refresh_token,
            expires_at: Date.now() + Number(refreshed.expires_in || 3600) * 1000,
            user: refreshed.user || session.user
        };
        localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
        return nextSession;
    } catch {
        localStorage.removeItem(SESSION_KEY);
        return null;
    }
}

async function checkout() {
    const cart = getCart();
    if (!cart.length) {
        showToast('Кошик порожній');
        return;
    }

    const session = await getValidSession();
    if (!session) {
        document.getElementById('authModal').classList.add('show');
        document.getElementById('authMessage').textContent = 'Щоб оформити замовлення, увійди або зареєструйся.';
        document.getElementById('authMessage').classList.remove('error');
        document.getElementById('authForm').hidden = false;
        document.getElementById('authLoggedIn').hidden = true;
        document.getElementById('authModeToggle').hidden = false;
        document.getElementById('signupFields').hidden = true;
        document.getElementById('authSubmit').textContent = 'Увійти';
        return;
    }

    const button = document.getElementById('checkoutButton');
    button.disabled = true;
    button.textContent = 'Оформлюємо…';
    try {
        const orderId = await supabaseRequest('/api/orders', {
            method: 'POST',
            accessToken: session.access_token,
            body: {
                items: cart.map(item => ({
                    source_id: Number(item.id),
                    quantity: Number(item.quantity)
                }))
            }
        });
        saveCart([]);
        toggleCart();
        showToast(`Замовлення оформлено: ${String(orderId).slice(0, 8)}`);
    } catch (error) {
        showToast(error.message || 'Не вдалося оформити замовлення. Кошик збережено.');
    } finally {
        button.disabled = false;
        button.textContent = 'Оформити замовлення';
    }
}
function toggleCart() {
    document.getElementById('cartPanel').classList.toggle('show');
    document.getElementById('cartOverlay').classList.toggle('show');
}

function updateCartUI() {
    const count = document.getElementById('cartCount');

    if (!count) return;

    const cart = getCart();

    count.textContent = cart.reduce(
        (sum, item) => sum + item.quantity,
        0
    );

    const items = document.getElementById('cartItems');

    items.innerHTML = cart.length
        ? cart.map(item => `
            <div class="cart-item">
                <span>
                    ${item.name} × ${item.quantity}
                    <br>
                    <b>${money(item.price * item.quantity)}</b>
                </span>

                <button data-remove="${item.id}">
                    Видалити
                </button>
            </div>
        `).join('')
        : '<p class="empty-state">Твій кошик поки порожній.</p>';

    document.getElementById('cartTotal').textContent = money(
        cart.reduce(
            (sum, item) => sum + item.price * item.quantity,
            0
        )
    );

    items.querySelectorAll('[data-remove]').forEach(btn => {
        btn.addEventListener('click', () => {
            saveCart(
                getCart().filter(
                    item => item.id !== Number(btn.dataset.remove)
                )
            );
        });
    });
}

async function loadProducts() {
    const response = await fetch('/api/products');

    if (!response.ok) {
        throw new Error('Не вдалося завантажити товари із Supabase');
    }

    const rows = await response.json();

    return rows.map(product => ({
        id: product.source_id,
        name: product.name,
        category: product.category,
        categoryName: product.category_name,
        price: Number(product.price),
        description: product.description,
        image: product.image_path,
        tag: product.tag
    }));
}
function productCard(product) {
    const favorites = getFavorites();

    return `
        <article class="product-card">
            <div class="product-image">
                <img
                    src="${product.image}"
                    alt="${product.name}"
                    loading="lazy"
                >

                ${product.tag
                    ? `<span class="product-tag">${product.tag}</span>`
                    : ''
                }

                <button
                    class="favorite-button ${favorites.includes(product.id) ? 'active' : ''}"
                    data-favorite="${product.id}"
                    aria-label="Додати в обране"
                >
                    ♥
                </button>
            </div>

            <div class="product-info">
                <span class="product-category">${product.categoryName}</span>

                <h3>${product.name}</h3>

                <p class="product-description">
                    ${product.description}
                </p>

                <div class="product-bottom">
                    <span class="product-price">
                        ${money(product.price)}
                    </span>

                    <button class="add-button" data-add="${product.id}">
                        Додати в кошик
                    </button>
                </div>
            </div>
        </article>
    `;
}

function attachProductActions(products, container) {
    container.querySelectorAll('[data-add]').forEach(btn => {
        btn.addEventListener('click', () => {
            const product = products.find(
                p => p.id === Number(btn.dataset.add)
            );

            const cart = getCart();

            const existing = cart.find(
                item => item.id === product.id
            );

            if (existing) {
                existing.quantity++;
            } else {
                cart.push({
                    ...product,
                    quantity: 1
                });
            }

            saveCart(cart);
            showToast(`${product.name} додано в кошик`);
        });
    });

    container.querySelectorAll('[data-favorite]').forEach(btn => {
        btn.addEventListener('click', () => {
            let favorites = getFavorites();

            const id = Number(btn.dataset.favorite);

            favorites = favorites.includes(id)
                ? favorites.filter(x => x !== id)
                : [...favorites, id];

            localStorage.setItem(
                'simpleStoreFavorites',
                JSON.stringify(favorites)
            );

            btn.classList.toggle(
                'active',
                favorites.includes(id)
            );

            const count = document.getElementById('favoritesCount');

            if (count) {
                count.textContent = favorites.length;
            }
        });
    });
}