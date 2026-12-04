
(() => {
  "use strict";

  const DATA_URL =
    "https://raw.githubusercontent.com/iran-market/iran-market.github.io/main/data/latest-toman.json";

  const CACHE_KEY = "masrouri-market-prices-v2";

  const BANK_SYMBOLS = {
    "MSR-000003": "COIN_QUARTER_RETAIL_IRR",
    "MSR-000002": "COIN_HALF_RETAIL_IRR",
    "MSR-000001": "COIN_EMAMI_RETAIL_IRR"
  };

  let snapshot = null;

  const style = document.createElement("style");
  style.textContent = `
    .masrouri-price-panel {
      margin: 0 0 22px;
      padding: 17px 20px;
      background: #fff;
      border: 1px solid #e1e8f1;
      border-right: 4px solid #d5a64b;
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
    }

    .masrouri-price-panel strong {
      color: #071a3a;
      font-size: 19px;
    }

    .masrouri-price-panel p {
      margin: 4px 0 0;
      color: #718096;
      font-size: 11px;
      line-height: 2;
    }

    .masrouri-price-status {
      font-size: 11px;
      color: #68788e;
      line-height: 2;
    }

    .masrouri-coin-price {
      margin-top: 10px;
      padding: 9px 10px;
      border-radius: 11px;
      background: #fff8e9;
      border: 1px solid #f1dfba;
    }

    .masrouri-coin-price strong {
      display: block;
      color: #805716;
      font-size: 17px;
      font-weight: 900;
      line-height: 1.8;
    }

    .masrouri-coin-price small {
      display: block;
      color: #8b7654;
      font-size: 10px;
      line-height: 1.8;
    }
  `;

  document.head.appendChild(style);

  const grid = document.getElementById("coinGrid");

  if (grid && !document.getElementById("masrouriPricePanel")) {
    const panel = document.createElement("div");

    panel.id = "masrouriPricePanel";
    panel.className = "masrouri-price-panel";

    panel.innerHTML = `
      <div>
        <div style="color:#a87520;font-size:12px;font-weight:800">
          نرخ مرجع طلا
        </div>

        <strong id="masrouriGoldPrice">
          در حال دریافت نرخ طلای ۱۸ عیار...
        </strong>

        <p>
          سکه عادی: ارزش طلای عیار ۹۰۰ + ۲ درصد
          <br>
          سکه بانکی: نرخ مستقل بازار
        </p>
      </div>

      <div
        class="masrouri-price-status"
        id="masrouriPriceStatus"
        aria-live="polite"
      >
        در حال اتصال به منبع قیمت...
      </div>
    `;

    grid.parentElement.insertBefore(panel, grid);
  }

  function faMoney(value) {
    return new Intl.NumberFormat("fa-IR", {
      maximumFractionDigits: 0
    }).format(Math.round(value)) + " تومان";
  }

  function faTime(value) {
    if (!value) return "زمان انتشار نامشخص";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "زمان انتشار نامشخص";
    }

    return new Intl.DateTimeFormat("fa-IR", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "Asia/Tehran"
    }).format(date);
  }

  function normalizeWeight(value) {
    const digits = "۰۱۲۳۴۵۶۷۸۹";

    return Number(
      String(value)
        .replace(/[۰-۹]/g, d => digits.indexOf(d))
        .replace(/٫/g, ".")
        .replace(/٬/g, "")
    );
  }

  function makeSnapshot(payload) {
    const root = payload && payload.data;
    const categories = root && root.categories;

    if (!categories || typeof categories !== "object") {
      throw new Error("ساختار اطلاعات قیمت معتبر نیست");
    }

    const items = Object.values(categories).flat();

    function read(symbol) {
      const item = items.find(x => x && x.symbol === symbol);

      if (
        !item ||
        !Number.isFinite(Number(item.price)) ||
        Number(item.price) <= 0
      ) {
        throw new Error("نرخ " + symbol + " موجود نیست");
      }

      if (item.currency !== "IRT") {
        throw new Error("واحد نرخ " + symbol + " تومان نیست");
      }

      return {
        price: Number(item.price),
        timestamp: item.timestamp_tehran || null,
        source: item.source || "منبع بازار",
        stale: item.stale === true
      };
    }

    const bank = {};

    Object.entries(BANK_SYMBOLS).forEach(([id, symbol]) => {
      bank[id] = read(symbol);
    });

    return {
      publishedAt:
        payload.meta?.published_at ||
        root.generated_at ||
        null,

      source:
        payload.meta?.source ||
        "منبع اطلاعات بازار",

      gold: read("GOLD_18K_IRR"),

      bank
    };
  }

  function getPrice(coin) {
    if (!snapshot) return null;

    if (coin.type === "عادی") {
      const weight = normalizeWeight(coin.weight);

      if (!Number.isFinite(weight) || weight <= 0) {
        return null;
      }

      const price =
        weight *
        snapshot.gold.price *
        (900 / 750) *
        1.02;

      return {
        price,
        stale: snapshot.gold.stale,
        basis: "طلای ۱۸ عیار + ۲٪"
      };
    }

    const bank = snapshot.bank[coin.id];

    if (!bank) return null;

    return {
      price: bank.price,
      stale: bank.stale,
      basis: "نرخ مستقل بازار بانکی"
    };
  }

  function createPriceBlock(coin) {
    const item = getPrice(coin);

    if (!item) {
      return `
        <div class="masrouri-coin-price">
          <strong>قیمت فعلاً در دسترس نیست</strong>
          <small>منتظر دریافت نرخ معتبر</small>
        </div>
      `;
    }

    return `
      <div class="masrouri-coin-price">
        <strong>${faMoney(item.price)}</strong>
        <small>
          ${item.basis}
          •
          ${item.stale ? "اطلاعات قدیمی منبع" : "وضعیت منبع: به‌روز"}
        </small>
      </div>
    `;
  }

  function paintCards() {
    if (typeof coins === "undefined") return;

    const target = document.getElementById("coinGrid");

    if (!target) return;

    target.innerHTML = coins.map(coin => `
      <article class="card">
        <div class="card-top">

          <div class="coin-photo">
            <img
              src="${imageURL(coin)}"
              alt="پلمپ ${coin.name} بورس سکه مسروری"
              loading="lazy"
              onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"
            >

            <div class="coin-fallback" style="display:none">
              سکه
            </div>
          </div>

          <div class="card-info">
            <h3>${coin.name}</h3>

            <span class="serial">${coin.id}</span>

            <div class="spec">
              ⚖ وزن: ${coin.weight} گرم
              <br>
              ◈ عیار: ۹۰۰
            </div>

            ${createPriceBlock(coin)}
          </div>
        </div>

        <div class="card-bottom">

          <div>
            <a href="${coinURL(coin)}">
              <img
                class="qr"
                src="${qrURL(coin)}"
                alt="QR اختصاصی ${coin.name}"
                loading="lazy"
              >
            </a>

            <div class="qr-text">QR اختصاصی</div>
          </div>

          <button
            class="btn"
            type="button"
            onclick="showCoin('${coin.id}',true)"
          >
            مشاهده مشخصات ←
          </button>

        </div>
      </article>
    `).join("");

  }

  function refreshDetailPrice(id) {
    const detail = document.getElementById("detail");
    const detailGrid = document.getElementById("detailGrid");

    if (!detail || !detailGrid) return;

    const coin = typeof findCoin === "function"
      ? findCoin(id)
      : null;

    if (!coin) return;

    const old = detailGrid.querySelector("[data-masrouri-price]");

    if (old) old.remove();

    const item = getPrice(coin);

    if (!item) return;

    const cell = document.createElement("div");

    cell.className = "detail-item";
    cell.dataset.masrouriPrice = "true";

    cell.innerHTML = `
      <small>قیمت سکه</small>
      <strong>${faMoney(item.price)}</strong>
      <small>${item.basis}</small>
    `;

    detailGrid.appendChild(cell);
  }

  function applySnapshot(data, fromCache) {
    snapshot = {
      ...data,
      fromCache
    };

    const goldLabel =
      document.getElementById("masrouriGoldPrice");

    const status =
      document.getElementById("masrouriPriceStatus");

    if (goldLabel) {
      goldLabel.textContent =
        "هر گرم طلای ۱۸ عیار: " +
        faMoney(snapshot.gold.price);
    }

    const oldData =
      fromCache ||
      snapshot.gold.stale ||
      Object.values(snapshot.bank).some(x => x.stale);

    if (status) {
      status.textContent =
        (oldData
          ? "آخرین اطلاعات ذخیره‌شده یا قدیمی منبع"
          : "اطلاعات دریافت شد"
        ) +
        " • منبع: " + snapshot.source +
        " • انتشار: " + faTime(snapshot.publishedAt);
    }

    paintCards();

    const params = new URLSearchParams(location.search);
    const id = params.get("code") || params.get("id");

    if (id) refreshDetailPrice(id);
  }

  async function updatePrices() {
    const status =
      document.getElementById("masrouriPriceStatus");

    try {
      const response = await fetch(DATA_URL, {
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error("HTTP " + response.status);
      }

      const payload = await response.json();

      const data = makeSnapshot(payload);

      applySnapshot(data, false);

      try {
        localStorage.setItem(
          CACHE_KEY,
          JSON.stringify(data)
        );
      } catch (_) {}

    } catch (error) {

      let cached = null;

      try {
        cached = JSON.parse(
          localStorage.getItem(CACHE_KEY) || "null"
        );
      } catch (_) {}

      if (cached && cached.gold && cached.bank) {
        applySnapshot(cached, true);
      } else {
        snapshot = null;
        paintCards();

        if (status) {
          status.textContent =
            "دریافت نرخ ناموفق بود؛ قیمت ساختگی نمایش داده نمی‌شود.";
        }
      }
    }
  }

  // جایگزینی نمایش کارت‌ها با نسخه قیمت‌دار
  window.renderCoins = paintCards;

  paintCards();

  updatePrices();

  // منبع قیمت طبق اطلاعات منتشرشده هر ۳۰ دقیقه به‌روزرسانی می‌شود.
  window.setInterval(updatePrices, 30 * 60 * 1000);

  // اتصال قیمت به صفحه استعلام
  if (typeof window.showCoin === "function") {
    const originalShowCoin = window.showCoin;

    window.showCoin = function(id, updateURL) {
      originalShowCoin(id, updateURL);
      refreshDetailPrice(id);
    };
  }

})();
