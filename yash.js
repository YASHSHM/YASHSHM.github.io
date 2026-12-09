document.addEventListener('DOMContentLoaded', () => {

    // ------------------- //
    // 1. Theme Toggler
    // ------------------- //
    const themeBtn = document.getElementById('theme-toggle');
const body = document.body;

// DEFAULT TO DARK MODE if no theme is saved
let savedTheme = localStorage.getItem('theme');

if (!savedTheme) {
    // No theme stored → set dark mode as default
    localStorage.setItem('theme', 'dark');
    savedTheme = 'dark';
}

if (savedTheme === 'dark') {
    body.classList.add('dark-mode');
    themeBtn.querySelector('i').classList.replace('fa-moon', 'fa-sun');
} else {
    body.classList.remove('dark-mode');
    themeBtn.querySelector('i').classList.replace('fa-sun', 'fa-moon');
}

themeBtn.addEventListener('click', () => {
    body.classList.toggle('dark-mode');
    const isDark = body.classList.contains('dark-mode');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    const icon = themeBtn.querySelector('i');
    icon.className = isDark ? 'fas fa-sun' : 'fas fa-moon';
    window.dispatchEvent(new Event('resize'));
});



    // ------------------- //
    // 2. INTERACTIVE ELLIPTIC CURVE BACKGROUND
    // ------------------- //
    // E: y^2 = x^3 + ax + b. The pointer sets (a, b); the curve turns singular exactly on
    // 4a^3 + 27b^2 = 0 (a node when a < 0, a cusp at a = b = 0), i.e. when the discriminant vanishes.
    const canvas = document.getElementById('math-canvas');
    if (canvas) {
        const ctx = canvas.getContext('2d');
        const header = canvas.parentElement;
        const caption = document.getElementById('curve-caption');
        const A_TOP = 1.5, A_BOT = -3.5, B_MAX = 2.6;   // pointer -> parameter window
        const HINT = 'Move your cursor over the header: it sets (a, b) in y² = x³ + ax + b. Can you find where Δ = 0?';
        const WARM = '245,158,11';
        const pointer = { x: 0, y: 0, active: false };
        let w = 0, h = 0, scale = 60, dpr = 1;
        let A = -1, B = 1, time = 0, hover = 0, last = 0, lastText = '';
        let running = false, visible = true, releaseTimer;

        const resize = () => {
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            w = header.offsetWidth; h = header.offsetHeight;
            canvas.width = w * dpr; canvas.height = h * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            scale = Math.max(45, Math.min(75, h / 9));
        };
        window.addEventListener('resize', resize);
        resize();

        const f = (x, a, b) => x * x * x + a * x + b;
        const bisect = (fn, lo, hi) => {
            const neg = fn(lo) < 0;
            for (let i = 0; i < 50; i++) {
                const m = (lo + hi) / 2;
                if ((fn(m) < 0) === neg) lo = m; else hi = m;
            }
            return (lo + hi) / 2;
        };
        const realRoots = (a, b) => {
            const R = 1 + Math.max(Math.abs(a), Math.abs(b)), g = x => f(x, a, b);
            if (a >= 0) return [bisect(g, -R, R)];
            const c = Math.sqrt(-a / 3);
            if (g(-c) < 0) return [bisect(g, c, R)];
            if (g(c) > 0) return [bisect(g, -R, -c)];
            return [bisect(g, -R, -c), bisect(g, -c, c), bisect(g, c, R)];
        };

        const sx = x => w / 2 + x * scale, sy = y => h / 2 - y * scale;
        const trace = (a, b, x0, x1, closed) => {
            const N = closed ? 110 : 170;
            const xAt = i => x0 + (x1 - x0) * (closed ? (1 - Math.cos(Math.PI * i / N)) / 2 : (i / N) ** 2);
            const yAt = x => Math.sqrt(Math.max(f(x, a, b), 0));
            ctx.beginPath();
            for (let i = N; i >= 0; i--) { const x = xAt(i); ctx[i === N ? 'moveTo' : 'lineTo'](sx(x), sy(yAt(x))); }
            for (let i = 1; i <= N; i++) { const x = xAt(i); ctx.lineTo(sx(x), sy(-yAt(x))); }
            if (closed) ctx.closePath();
            ctx.stroke();
        };
        const drawCurve = (a, b) => {
            const r = realRoots(a, b), e = r[r.length - 1];
            const xR = w / (2 * scale) + 0.5, yMax = (h / 2 + 40) / scale;
            let xEnd = xR;
            if (f(xR, a, b) > yMax * yMax) xEnd = bisect(x => f(x, a, b) - yMax * yMax, e, xR);
            if (xEnd > e) trace(a, b, e, xEnd, false);
            if (r.length === 3) {
                if (r[1] - r[0] > 0.02) trace(a, b, r[0], r[1], true);
                else { ctx.beginPath(); ctx.arc(sx(r[0]), sy(0), 2, 0, 7); ctx.fill(); }
            }
        };

        // Faint map of the parameter plane: the dashed curve is Δ = 0 (cusp at its tip).
        const drawLocus = (alpha, dark) => {
            ctx.save();
            ctx.setLineDash([3, 7]); ctx.lineWidth = 1;
            ctx.strokeStyle = `rgba(${dark ? '148,163,184' : '71,85,105'},${0.5 * alpha})`;
            ctx.beginPath();
            for (let i = 0; i <= 80; i++) {
                const s = -1.1 + 2.2 * i / 80, a = -3 * s * s, b = 2 * s ** 3;
                const px = w * (0.5 + b / (2 * B_MAX)), py = h * (A_TOP - a) / (A_TOP - A_BOT);
                i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
            }
            ctx.stroke();
            ctx.restore();
        };

        // Pointer -> (a, b), with a magnetic pull toward the node curve and the cusp.
        const target = () => {
            const a = A_TOP + (A_BOT - A_TOP) * (pointer.y / h);
            let b = (pointer.x / w - 0.5) * 2 * B_MAX;
            if (a < 0) {
                const m = 4 * Math.pow(-a, 3), n = 27 * b * b;
                const r = (n - m) / (n + m + 0.3);
                b += ((b < 0 ? -1 : 1) * Math.sqrt(m / 27) - b) * Math.exp(-((r / 0.08) ** 2));
            }
            const k = Math.exp(-((Math.hypot(a, b) / 0.3) ** 2));
            return [a * (1 - k), b * (1 - k)];
        };

        const frame = (ts) => {
            if (!visible) { running = false; return; }
            const dt = Math.min((ts - last) / 1000, 0.05) || 0.016; last = ts;
            time += dt * 1.2;
            const k = 1 - Math.exp(-dt * 7);
            hover += ((pointer.active ? 1 : 0) - hover) * k;
            const [tA, tB] = pointer.active ? target() : [-1 + Math.sin(time * 0.5), 1];
            A += (tA - A) * k; B += (tB - B) * k;

            const dark = body.classList.contains('dark-mode');
            const D = 4 * A ** 3 + 27 * B * B;                       // discriminant = -16 * D
            const r = D / (4 * Math.abs(A) ** 3 + 27 * B * B + 0.3);
            const rho = Math.hypot(A, B);
            const g = Math.exp(-((r / 0.1) ** 2));                   // closeness to singular
            const xs = (rho < 0.12 || A >= 0) ? 0 : (B >= 0 ? 1 : -1) * Math.sqrt(-A / 3);

            ctx.clearRect(0, 0, w, h);
            if (hover > 0.01) drawLocus(hover, dark);
            const col = dark ? '96,165,250' : '37,99,235';
            ctx.strokeStyle = ctx.fillStyle = `rgba(${col},${(dark ? 0.4 : 0.32) + 0.35 * g})`;
            ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
            drawCurve(A, B);

            if (g > 0.03) {                                          // glow at the singular point
                const px = sx(xs), py = sy(0), R = (22 + 26 * g) * (1 + 0.12 * Math.sin(time * 6));
                const grd = ctx.createRadialGradient(px, py, 0, px, py, R);
                grd.addColorStop(0, `rgba(${WARM},${0.8 * g})`);
                grd.addColorStop(1, `rgba(${WARM},0)`);
                ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(px, py, R, 0, 7); ctx.fill();
                ctx.fillStyle = `rgba(${WARM},${g})`; ctx.beginPath(); ctx.arc(px, py, 3.2, 0, 7); ctx.fill();
            }
            if (hover > 0.01) {                                      // where (a, b) sits on the map
                ctx.strokeStyle = `rgba(${col},${0.8 * hover})`; ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(w * (0.5 + B / (2 * B_MAX)), h * (A_TOP - A) / (A_TOP - A_BOT), 4, 0, 7);
                ctx.stroke();
            }

            if (caption) {
                let text = HINT, singular = false;
                if (pointer.active) {
                    const sgn = v => (v < 0 ? '− ' : '+ ') + Math.abs(v).toFixed(2);
                    let state;
                    if (rho < 0.05) { state = 'cusp, Δ = 0'; singular = true; }
                    else if (A < 0 && Math.abs(r) < 0.03) {
                        state = B > 0 ? 'node, Δ = 0: the oval meets the other branch' : 'node, Δ = 0: the oval shrinks to a point';
                        singular = true;
                    }
                    else state = D < 0 ? 'smooth, Δ > 0: two components' : 'smooth, Δ < 0: one component';
                    text = `y² = x³ ${sgn(A)}x ${sgn(B)}   (${state})`;
                }
                if (text !== lastText) { caption.textContent = text; lastText = text; }
                caption.classList.toggle('active', pointer.active);
                caption.classList.toggle('singular', singular);
            }
            requestAnimationFrame(frame);
        };

        const setPointer = (e) => {
            const bb = header.getBoundingClientRect();
            pointer.x = e.clientX - bb.left; pointer.y = e.clientY - bb.top;
            pointer.active = true; clearTimeout(releaseTimer);
        };
        header.addEventListener('pointermove', setPointer);
        header.addEventListener('pointerdown', setPointer);
        header.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') pointer.active = false; });
        header.addEventListener('pointerup', (e) => {
            if (e.pointerType !== 'mouse') releaseTimer = setTimeout(() => { pointer.active = false; }, 1800);
        });
        header.addEventListener('pointercancel', () => { pointer.active = false; });

        const start = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
        new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) start(); }).observe(header);
        start();
    }

    // ------------------- //
    // 3. Prime Generator
    // ------------------- //
    const btnPrime = document.getElementById('btn-prime');
    const outPrime = document.getElementById('out-prime');
    
    if (btnPrime) {
        btnPrime.addEventListener('click', () => {
            const val = document.getElementById('prime-limit').value;
            const n = parseInt(val);

            if (!n || n < 2) {
                outPrime.innerHTML = "Please enter N ≥ 2";
                return;
            }
            if (n > 10000) {
                outPrime.innerHTML = "Limit too high for demo (max 10,000)";
                return;
            }
            
            const sieve = new Array(n + 1).fill(true);
            sieve[0] = sieve[1] = false;
            for (let i = 2; i * i <= n; i++) {
                if (sieve[i]) {
                    for (let j = i * i; j <= n; j += i) sieve[j] = false;
                }
            }
            
            const primes = [];
            for (let i = 2; i <= n; i++) if (sieve[i]) primes.push(i);

            outPrime.innerHTML = primes.join(', ');
        });
    }

    // ------------------- //
    // 4. RSA Visualizer
    // ------------------- //
    const btnRsa = document.getElementById('btn-rsa');
    const outRsa = document.getElementById('out-rsa');

    if (btnRsa) {
        btnRsa.addEventListener('click', () => {
            const msg = document.getElementById('rsa-msg').value;
            if (!msg) {
                outRsa.innerHTML = "Please enter text";
                return;
            }
            const n = 143n;
            const e = 7n;
            
            let encryptedArr = [];
            for (let i = 0; i < msg.length; i++) {
                const charCode = BigInt(msg.charCodeAt(i));
                const c = (charCode ** e) % n;
                encryptedArr.push(Number(c));
            }
            outRsa.innerHTML = `Ciphertext: [${encryptedArr.join(', ')}]`;
        });
    }

    // ------------------- //
    // 5. Books & Modals
    // ------------------- //
    const projectCards = document.querySelectorAll('.project-card-minimal');
    const closeBtns = document.querySelectorAll('.close-btn');

    projectCards.forEach(card => {
        card.addEventListener('click', () => {
            const modalId = card.getAttribute('data-modal');
            const modal = document.getElementById(modalId);
            if(modal) modal.classList.add('active');
        });
    });

    closeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            btn.closest('.modal').classList.remove('active');
        });
    });

    window.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal')) {
            e.target.classList.remove('active');
        }
    });

    // Bookshelf Links
    const books = document.querySelectorAll('.book');
    books.forEach(book => {
        book.addEventListener('click', () => {
            if(book.dataset.link) window.open(book.dataset.link, '_blank');
        });
    });

    // ------------------- //
    // 6. Scroll Reveal
    // ------------------- //
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) entry.target.classList.add('active');
        });
    }, { threshold: 0.1 });

    document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
    
    // ------------------- //
    // 7. Contact Form Simulation
    // ------------------- //
    const form = document.getElementById('contact-form');
    if(form) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const status = document.getElementById('form-status');
            status.textContent = "Message Sent! (Demo)";
            status.style.color = "green";
            form.reset();
        });
    }
});

// ------------------- //
    // 8. NEW: Profile Image Slideshow
    // ------------------- //
    const profileImages = document.querySelectorAll('.profile-image-wrapper img');
    
    if (profileImages.length > 1) {
        let currentImageIndex = 0;
        
        setInterval(() => {
            // 1. Remove active class from current
            profileImages[currentImageIndex].classList.remove('active');
            
            // 2. Calculate next index (loop back to 0 at the end)
            currentImageIndex = (currentImageIndex + 1) % profileImages.length;
            
            // 3. Add active class to next
            profileImages[currentImageIndex].classList.add('active');
            
        }, 4000); // Change image every 4000ms (4 seconds)
    }
