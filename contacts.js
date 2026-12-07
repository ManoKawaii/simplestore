document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('contactForm');

    form.addEventListener('submit', event => {
        event.preventDefault();

        document.getElementById('contactStatus').textContent =
            'Дякуємо! Форма працює в демонстраційному режимі; для надсилання листів потрібен сервер.';

        form.reset();
    });
});