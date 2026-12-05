/* ============================================================
   src/ui/bottomSheet.js
   Responsive Bottom Sheet component for Mobile UX.
   Replaces modales with accessible bottom-swipe sheets.
   ============================================================ */
import { escapeHtml } from "../core/utils.js";

export function mountBottomSheet({ title, contentHTML, onClose }) {
    const container = document.getElementById('bottom-sheet-container');
    if (!container) return;

    // Una sola hoja a la vez: reabrir no debe apilar hojas ni fondos.
    container.innerHTML = '';

    // Create backdrop and sheet
    const backdrop = document.createElement('div');
    backdrop.className = 'bottom-sheet-backdrop';

    const sheet = document.createElement('div');
    sheet.className = 'bottom-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', String(title ?? ''));

    sheet.innerHTML = `
        <div class="bottom-sheet__handle"></div>
        <div class="bottom-sheet__header">
            <h3 class="bottom-sheet__title">${escapeHtml(title)}</h3>
            <button type="button" class="bottom-sheet__close" aria-label="${document.documentElement.lang === 'en' ? 'Close' : 'Cerrar'}">×</button>
        </div>
        <div class="bottom-sheet__content">
            ${contentHTML}
        </div>
    `;

    container.appendChild(backdrop);
    container.appendChild(sheet);

    // Entrance animation
    requestAnimationFrame(() => {
        backdrop.classList.add('active');
        sheet.classList.add('active');
    });

    const previousFocus = document.activeElement;
    let closed = false;
    const onKeydown = (e) => { if (e.key === 'Escape') close(); };
    const close = () => {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKeydown);
        backdrop.classList.remove('active');
        sheet.classList.remove('active');
        setTimeout(() => {
            // Solo vaciar si esta hoja sigue montada (pudo abrirse otra entretanto)
            if (sheet.isConnected) container.innerHTML = '';
            if (onClose) onClose();
            if (previousFocus && typeof previousFocus.focus === 'function' && previousFocus.isConnected) previousFocus.focus();
        }, 300);
    };

    backdrop.addEventListener('click', close);
    const closeBtn = sheet.querySelector('.bottom-sheet__close');
    closeBtn.addEventListener('click', close);
    document.addEventListener('keydown', onKeydown);
    requestAnimationFrame(() => closeBtn.focus());

    // Initializate ZingTouch for swipe down to close
    if (window.ZingTouch) {
        const zt = new ZingTouch.Region(sheet);
        zt.bind(sheet.querySelector('.bottom-sheet__handle'), 'swipe', (e) => {
            const angle = e.detail.data[0].currentDirection;
            if (angle > 225 && angle < 315) { // Downward swipe
                close();
            }
        });
    }

    return { close };
}
