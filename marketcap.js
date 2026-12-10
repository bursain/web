const cryptoMap = new Map();
const binanceToIdMap = new Map();

const formatPrice = (price) => {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: price < 1 ? 4 : 2,
        maximumFractionDigits: price < 1 ? 4 : 2
    }).format(price);
};

// 1. Fetch Metadata via CoinGecko (REST API) - sparkline=true untuk data Line Chart
async function fetchCoinGeckoData() {
    const url = 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=30&page=1&sparkline=true';
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP Error: ${res.status}`);
    return await res.json();
}

// 2. Inisialisasi Data Awal
async function initCryptoData() {
    try {
        const data = await fetchCoinGeckoData();
        
        data.forEach(coin => {
            const symbolUpper = coin.symbol.toUpperCase();
            const binancePair = `${symbolUpper}USDT`; 
            
            cryptoMap.set(coin.id, {
                id: coin.id,
                symbol: symbolUpper,
                name: coin.name,
                image: coin.image,
                price: parseFloat(coin.current_price) || 0,
                change: parseFloat(coin.price_change_percentage_24h) || 0,
                marketCap: parseFloat(coin.market_cap) || 0,
                sparkline: coin.sparkline_in_7d ? coin.sparkline_in_7d.price : [],
                trend: 'none',
                resetTimer: null
            });
            
            binanceToIdMap.set(binancePair, coin.id);
        });

        initTicker();
        renderContainers();
        renderTopCoinWidget(); // Render Market Cap Terbesar & Chart
        
        startBinanceWebSocket(); 
        
        setInterval(() => requestAnimationFrame(() => {
            renderContainers();
            renderTopCoinWidget();
        }), 3000);
        
    } catch (err) {
        console.error("Gagal memuat data CoinGecko:", err);
        const container = document.getElementById('crypto-ticker');
        if (container) container.innerHTML = `<span class="text-danger px-4">Failed to Connection Server, Refresh Browser your</span>`;
    }
}

// 3. Render Ticker DOM 
function initTicker() {
    const container = document.getElementById('crypto-ticker');
    if (!container) return;
    
    const list = Array.from(cryptoMap.values());
    
    const createTickerItem = (coin) => {
        const changeClass = coin.change >= 0 ? 'text-success' : 'text-danger';
        const changeSymbol = coin.change >= 0 ? '▲' : '▼';
        
        return `
            <div class="coin-${coin.id} flex-shrink-0 d-inline-flex align-items-center gap-2 px-4 border-end text-white">
                <img src="${coin.image}" alt="${coin.name}" width="24" height="24" class="rounded-circle">
                <span class="fw-bold text-white">${coin.symbol}</span>
                <span class="t-price fw-bolder text-white px-2 rounded transition-all">${formatPrice(coin.price)}</span>
                <span class="t-change ${changeClass} fw-bold small">${changeSymbol} ${Math.abs(coin.change).toFixed(2)}%</span>
            </div>
        `;
    };

    const htmlString = list.map(createTickerItem).join('');
    container.innerHTML = htmlString + htmlString; 
}

// 4. Render Top 5 Gainers & Losers
function renderContainers() {
    const list = Array.from(cryptoMap.values());
    const top5Gainers = [...list].filter(c => c.change > 0).sort((a, b) => b.change - a.change).slice(0, 5);
    const top5Losers = [...list].filter(c => c.change < 0).sort((a, b) => a.change - b.change).slice(0, 5);

    const gainersContainer = document.getElementById('gainers-container');
    const declinersContainer = document.getElementById('decliners-container');

    const createRowHTML = (coin, isGainer) => {
        let priceClasses = 'text-dark';
        if (coin.trend === 'up') priceClasses = 'bg-success text-dark px-2 py-1 rounded shadow-sm';
        if (coin.trend === 'down') priceClasses = 'bg-danger text-dark px-2 py-1 rounded shadow-sm';

        return `
            <div class="d-flex align-items-center justify-content-between mb-3 pb-2 border-bottom">
                <span class="d-flex align-items-center gap-2">
                    <img src="${coin.image}" alt="${coin.symbol}" width="25" height="25" class="rounded-circle"> 
                    <span class="fw-bold text-dark small">${coin.symbol}</span>
                </span>
                <span class="fw-medium text-end d-flex flex-column align-items-end">
                    <span class="d-inline-block ${priceClasses} t-price small text-dark mb-1 transition-all">
                        ${formatPrice(coin.price)}
                    </span> 
                    <span class="${isGainer ? 'text-success' : 'text-danger'} fw-bold">
                        ${isGainer ? '+' : ''}${coin.change.toFixed(2)}%
                    </span>
                </span>
            </div>
        `;
    };

    if (gainersContainer) gainersContainer.innerHTML = top5Gainers.map(coin => createRowHTML(coin, true)).join('');
    if (declinersContainer) declinersContainer.innerHTML = top5Losers.map(coin => createRowHTML(coin, false)).join('');
}

// 5. Generator SVG Line Chart Murni
function generateSparklineSVG(data, width = 400, height = 100) {
    if (!data || data.length === 0) return '';
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const stepX = width / (data.length - 1);

    const points = data.map((val, index) => {
        const x = index * stepX;
        const y = height - ((val - min) / range) * height;
        return `${x},${y}`;
    }).join(' ');

    const isUp = data[0] <= data[data.length - 1];
    const color = isUp ? '#198754' : '#dc3545'; // Hijau jika naik, merah jika turun

    return `
        <svg viewBox="0 -10 ${width} ${height + 20}" class="w-100 h-100" preserveAspectRatio="none" style="min-height: 80px;">
            <polyline fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${points}" />
        </svg>
    `;
}

// 6. Render Widget Market Cap Terbesar + Chart
function renderTopCoinWidget() {
    const list = Array.from(cryptoMap.values());
    if (list.length === 0) return;
    
    // Ambil koin urutan pertama (Market Cap Terbesar, biasanya Bitcoin)
    const topCoin = list.sort((a, b) => b.marketCap - a.marketCap)[0];

    const logoEl = document.getElementById('top-coin-logo');
    const titleEl = document.getElementById('top-coin-title');
    const symbolEl = document.getElementById('top-coin-symbol');
    const priceEl = document.getElementById('top-coin-price'); 
    const changeEl = document.getElementById('top-coin-change');
    const mcDetailEl = document.getElementById('top-coin-mc-detail');
    const chartEl = document.getElementById('top-coin-chart');

    const isUp = topCoin.change >= 0;
    const formattedMC = formatPrice(topCoin.marketCap).split('.')[0]; 
    const formattedPrice = formatPrice(topCoin.price); 

    if (logoEl) {
        logoEl.innerHTML = `<img src="${topCoin.image}" width="40" height="40" class="rounded-circle" alt="${topCoin.symbol}">`;
        logoEl.style.color = "transparent"; 
    }
    
    // Suntikkan data Nama & Simbol beserta penambahan class text-light
    if (titleEl) {
        titleEl.textContent = topCoin.name;
        titleEl.classList.add('text-dark');
    }
    if (symbolEl) {
        symbolEl.textContent = topCoin.symbol;
        symbolEl.classList.add('text-dark');
    }

    if (priceEl) priceEl.textContent = formattedPrice;
    if (mcDetailEl) mcDetailEl.textContent = formattedMC;

    if (changeEl) {
        changeEl.className = `fw-bold ${isUp ? 'text-success' : 'text-danger'}`;
        changeEl.textContent = `${isUp ? '▲' : '▼'} ${Math.abs(topCoin.change).toFixed(2)}%`;
    }

    if (chartEl && topCoin.sparkline.length > 0) {
        if (!chartEl.hasAttribute('data-rendered')) {
            chartEl.innerHTML = generateSparklineSVG(topCoin.sparkline, 400, 80);
            chartEl.setAttribute('data-rendered', 'true');
        }
    }
}

// 7. Update DOM Element
function updateTickerDOM(coin) {
    const elements = document.querySelectorAll(`.coin-${coin.id}`);
    const isUp = coin.change >= 0;
    const changeClass = isUp ? 'text-success' : 'text-danger';
    const changeIcon = isUp ? '▲' : '▼';

    elements.forEach(item => {
        const priceEl = item.querySelector('.t-price');
        const changeEl = item.querySelector('.t-change');

        if (priceEl && priceEl.textContent !== formatPrice(coin.price)) {
            priceEl.textContent = formatPrice(coin.price);
            
            if (coin.trend === 'up') priceEl.className = 't-price fw-bolder px-2 rounded bg-success text-dark transition-all';
            else if (coin.trend === 'down') priceEl.className = 't-price fw-bolder px-2 rounded bg-danger text-dark transition-all';
        }

        if (changeEl) {
            changeEl.textContent = `${changeIcon} ${Math.abs(coin.change).toFixed(2)}%`;
            changeEl.className = `t-change fw-bold small ${changeClass}`;
        }
    });
}

// 8. Binance WebSocket Stream untuk Real-Time Harga
function startBinanceWebSocket() {
    const ws = new WebSocket('wss://stream.binance.com:9443/ws/!miniTicker@arr');

    ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        
        if (!Array.isArray(data)) return;

        data.forEach(ticker => {
            const coinId = binanceToIdMap.get(ticker.s);
            if (coinId) {
                const current = cryptoMap.get(coinId);
                const closePrice = parseFloat(ticker.c); 
                const openPrice = parseFloat(ticker.o);
                
                let hasPriceChanged = false;

                if (closePrice > current.price) current.trend = 'up';
                else if (closePrice < current.price) current.trend = 'down';
                else current.trend = 'none';

                if (closePrice !== current.price) {
                    current.price = closePrice;
                    
                    if (openPrice && openPrice > 0) {
                        current.change = ((closePrice - openPrice) / openPrice) * 100;
                    }
                    
                    hasPriceChanged = true;
                }

                if (hasPriceChanged && current.trend !== 'none') {
                    requestAnimationFrame(() => updateTickerDOM(current));
                    
                    if (current.resetTimer) clearTimeout(current.resetTimer);
                    
                    current.resetTimer = setTimeout(() => {
                        if (cryptoMap.has(coinId)) {
                            cryptoMap.get(coinId).trend = 'none';
                            const els = document.querySelectorAll(`.coin-${coinId} .t-price`);
                            // Diubah kembali ke text-white sesuai format ticker
                            els.forEach(el => el.className = 't-price fw-bolder text-dark px-2 rounded transition-all');
                        }
                    }, 800); 
                }
            }
        });
    };

    ws.onerror = (err) => console.error("Binance WebSocket Error:", err);
    ws.onclose = () => {
        console.warn("Binance WebSocket disconnected. Attempting to reconnect....");
        setTimeout(startBinanceWebSocket, 3000); 
    };
}

// 9. Integrasi Load Data & Preloader Removal
window.addEventListener("load", async function() {
    await initCryptoData();
    
    const preloader = document.getElementById("preloader");
    if (preloader) {
        preloader.style.opacity = "0";
        preloader.style.visibility = "hidden";
        
        setTimeout(() => {
            preloader.remove();
        }, 500); 
    }
});
