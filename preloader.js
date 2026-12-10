// === 0. PRELOADER === //
(function () {
    // ===== KONFIGURASI WAKTU (ms) ===== //
    const CONFIG = {
        maxWaitHTML5: 8000,        // batas aman menunggu HTML5 + Bootstrap siap
        extraDelayGoodSignal: 5000, // tambahan waktu bila sinyal bagus
        closeDelay: 10000,         // waktu tambahan setelah progress 100%
        stepDelay: 400             // jeda antar tahap UI
    };

    // =====================================================
    // TAHAP A: TUNGGU HTML5 BERJALAN
    // 1) DOM selesai di-parsing (interactive / complete)
    // 2) Struktur inti HTML5 terbentuk (html, head, body + isi)
    // 3) Browser sudah melewati siklus paint (2x requestAnimationFrame)
    // 4) Elemen preloader & utility Bootstrap 5 sudah aktif
    // Setelah itu preloader langsung dieksekusi (tanpa delay tetap).
    // =====================================================
    function isHTML5StructureReady() {
        const isDOMParsed =
            document.readyState === "interactive" ||
            document.readyState === "complete";

        const hasCoreHTML5 = Boolean(
            document.documentElement &&
            document.head &&
            document.body &&
            document.body.children.length > 0
        );

        return isDOMParsed && hasCoreHTML5;
    }

    function isPreloaderReady() {
        const preloader = document.getElementById("preloader");
        const networkBox = document.getElementById("preloader-network");
        const tipBox = document.getElementById("preloader-tip-box");
        const progressBox = document.getElementById("preloader-progress-box");
        const progressBar = document.getElementById("preloader-bar");
        const logoImg = preloader ? preloader.querySelector("img") : null;

        if (!preloader || !networkBox || !tipBox || !progressBox || !progressBar) {
            return false;
        }

        if (logoImg && !logoImg.complete) {
            return false;
        }

        const preloaderStyle = window.getComputedStyle(preloader);
        const networkStyle = window.getComputedStyle(networkBox);

        return (
            preloaderStyle.position === "fixed" && // utility: position-fixed
            networkStyle.opacity === "0"           // utility: opacity-0
        );
    }

    function whenHTML5Running(callback) {
        const startTime = Date.now();
        let started = false;

        function run() {
            if (started) return;
            started = true;
            callback();
        }

        function check() {
            const elapsed = Date.now() - startTime;

            if (isHTML5StructureReady() && isPreloaderReady()) {
                run();
            } else if (elapsed >= CONFIG.maxWaitHTML5 && isHTML5StructureReady()) {
                run(); // fallback agar tidak macet
            } else {
                requestAnimationFrame(check);
            }
        }

        // Pastikan struktur HTML5 sudah tampil (painted) sebelum mengecek
        function afterParsed() {
            requestAnimationFrame(() => {
                requestAnimationFrame(check);
            });
        }

        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", afterParsed, { once: true });
        } else {
            afterParsed();
        }
    }

    // =====================================================
    // TAHAP B: EKSEKUSI PRELOADER (hanya setelah HTML5 berjalan)
    // =====================================================
    function initPreloader() {
        const preloader = document.getElementById("preloader");
        const networkBox = document.getElementById("preloader-network");
        const tipBox = document.getElementById("preloader-tip-box");
        const progressBox = document.getElementById("preloader-progress-box");

        const progressBar = document.getElementById("preloader-bar");
        const statusText = document.getElementById("preloader-status");
        const percentText = document.getElementById("preloader-percent");
        const signalBars = document.querySelectorAll("#signal-bars span");
        const networkText = document.getElementById("network-text");
        const tipText = document.getElementById("preloader-tip");

        if (!preloader || !progressBar) return;

        // Tampilkan preloader dengan transisi halus
        preloader.classList.remove("d-none");
        requestAnimationFrame(() => {
            preloader.classList.remove("opacity-0");
            preloader.classList.add("opacity-100");
        });

        let currentProgress = 0;
        let isFinished = false;
        let isPageLoaded = document.readyState === "complete";
        let isGoodSignal = false;
        let canClosePreloader = false;
        let isUIReady = false;

        let observer = null;
        let fallbackTimer = null;
        let tipTimer = null;

        function updateProgress(percent, text) {
            currentProgress = Math.min(100, Math.max(currentProgress, Math.round(percent)));
            progressBar.style.width = currentProgress + "%";
            progressBar.setAttribute("aria-valuenow", currentProgress);
            if (percentText) percentText.textContent = currentProgress + "%";
            if (statusText && text) statusText.textContent = text;
        }

        // === TAHAP 1: LOGIKA SINYAL JARINGAN === //
        const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;

        function renderSignal(activeBars, colorClass, label) {
            signalBars.forEach((bar, index) => {
                bar.className = "rounded-1 " + (index < activeBars ? colorClass : "bg-secondary bg-opacity-25");
            });
            if (networkText) networkText.textContent = label;
        }

        function updateNetworkStatus() {
            if (!navigator.onLine) {
                isGoodSignal = false;
                renderSignal(0, "bg-danger", "Offline • Tidak ada koneksi");
                return;
            }

            if (connection) {
                const type = (connection.effectiveType || "").toLowerCase();
                const speed = connection.downlink ? ` (${connection.downlink} Mbps)` : "";

                if (type === "4g") {
                    isGoodSignal = true;
                    renderSignal(4, "bg-success", `4G • Cepat${speed}`);
                } else if (type === "3g") {
                    isGoodSignal = false;
                    renderSignal(3, "bg-info", `3G • Sedang${speed}`);
                } else if (type === "2g") {
                    isGoodSignal = false;
                    renderSignal(2, "bg-warning", `2G • Lambat${speed}`);
                } else if (type === "slow-2g") {
                    isGoodSignal = false;
                    renderSignal(1, "bg-danger", `Sangat Lambat${speed}`);
                } else {
                    isGoodSignal = true;
                    renderSignal(4, "bg-success", `Online${speed}`);
                }
            } else {
                isGoodSignal = true;
                renderSignal(4, "bg-success", "Online • Terhubung");
            }
        }

        // === TAHAP 2: LOGIKA TIPS BERGILIR === //
        const tipsList = [
            "Gunakan koneksi internet yang stabil agar data harga selalu real-time.",
            "Selalu periksa tren pasar dan volume transaksi sebelum mengambil keputusan.",
            "Aktifkan autentikasi dua faktor (2FA) untuk menjaga keamanan akun Anda.",
            "Diversifikasi portofolio dapat membantu mengelola risiko pergerakan aset."
        ];

        function showTipsUI() {
            if (tipBox) tipBox.classList.replace("opacity-0", "opacity-100");
            let tipIndex = Math.floor(Math.random() * tipsList.length);
            if (tipText) tipText.textContent = tipsList[tipIndex];

            tipTimer = setInterval(() => {
                if (!tipText) return;
                tipText.classList.replace("opacity-100", "opacity-0");

                setTimeout(() => {
                    tipIndex = (tipIndex + 1) % tipsList.length;
                    tipText.textContent = tipsList[tipIndex];
                    tipText.classList.replace("opacity-0", "opacity-100");
                }, 300);
            }, 2500);
        }

        // === TAHAP 3: TAMPILKAN UI PROGRESS (BELUM BERJALAN) === //
        function showProgressUI() {
            if (progressBox) progressBox.classList.replace("opacity-0", "opacity-100");
            updateProgress(0, "Menyiapkan...");
        }

        // === TAHAP 4: JALANKAN PROSES PRELOADER (SETELAH SEMUA UI TAMPIL) === //
        function runPreloaderProcess() {
            if (!isUIReady || isFinished) return;

            updateProgress(5, "Memuat halaman...");

            if ("PerformanceObserver" in window) {
                try {
                    observer = new PerformanceObserver((list) => {
                        if (isFinished) return;
                        list.getEntries().forEach((entry) => {
                            const fileName = entry.name.split("/").pop().split("?")[0] || "assets";
                            if (currentProgress < 90) {
                                updateProgress(currentProgress + 4, `Memuat: ${fileName}`);
                            }
                        });
                    });
                    observer.observe({ type: "resource", buffered: true });
                } catch (e) {}
            }

            fallbackTimer = setInterval(() => {
                if (currentProgress < 95 && !isFinished) {
                    const step = isGoodSignal ? 3 : 5;
                    updateProgress(currentProgress + step, "Menyiapkan data aset...");
                }
            }, 250);

            const extraDelay = isGoodSignal ? CONFIG.extraDelayGoodSignal : 0;
            setTimeout(() => {
                canClosePreloader = true;
                if (isPageLoaded) finishPreloader();
            }, extraDelay);
        }

        // === PENYELESAIAN PRELOADER === //
        function finishPreloader() {
            if (isFinished) return;
            isFinished = true;

            clearInterval(fallbackTimer);
            if (observer) observer.disconnect();

            updateProgress(100, "Selesai!");

            setTimeout(() => {
                clearInterval(tipTimer);
                window.removeEventListener("online", updateNetworkStatus);
                window.removeEventListener("offline", updateNetworkStatus);
                if (connection) connection.removeEventListener("change", updateNetworkStatus);

                preloader.classList.remove("opacity-100");
                preloader.classList.add("opacity-0");

                setTimeout(() => {
                    preloader.classList.add("d-none");
                }, 500);
            }, CONFIG.closeDelay);
        }

        // === EKSEKUSI BERURUTAN (SEQUENCE) === //
        updateNetworkStatus();
        if (networkBox) networkBox.classList.replace("opacity-0", "opacity-100");
        window.addEventListener("online", updateNetworkStatus);
        window.addEventListener("offline", updateNetworkStatus);
        if (connection) connection.addEventListener("change", updateNetworkStatus);

        setTimeout(() => {
            showTipsUI();

            setTimeout(() => {
                showProgressUI();

                setTimeout(() => {
                    isUIReady = true;
                    runPreloaderProcess();
                }, CONFIG.stepDelay);
            }, CONFIG.stepDelay);
        }, CONFIG.stepDelay);

        if (!isPageLoaded) {
            window.addEventListener("load", () => {
                isPageLoaded = true;
                if (isUIReady && canClosePreloader) finishPreloader();
            }, { once: true });
        }
    }

    // =====================================================
    // ENTRY POINT
    // Sembunyikan preloader sejak awal, lalu jalankan
    // initPreloader() HANYA saat HTML5 sudah berjalan.
    // =====================================================
    function hideInitially() {
        const el = document.getElementById("preloader");
        if (el) {
            el.classList.add("d-none", "opacity-0");
            el.classList.remove("opacity-100");
        }
    }

    hideInitially();
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", hideInitially, { once: true });
    }

    whenHTML5Running(initPreloader);
})();
// === END PRELOADER === //
