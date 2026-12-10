
"use strict";

(async function MasrouriCatalogSync() {
  const SUPABASE_URL = "https://votfgccikwehvynbhhtx.supabase.co";
  const SUPABASE_KEY = "sb_publishable_qdF5kDrXd2TVZIGhJiXmzA_5EL7TVw-";
  const REFRESH_INTERVAL = 60000;

  const $ = id => document.getElementById(id);
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  }[c]));

  const number = value => new Intl.NumberFormat("fa-IR").format(Number(value) || 0);
  const weightText = value => new Intl.NumberFormat("fa-IR", {
    maximumFractionDigits: 3
  }).format(Number(value) || 0);

  const categories = {
    coin: "سکه",
    bar: "شمش",
    parsian: "پارسیان",
    other: "سایر محصولات"
  };

  const originalCoins = [...coins];
  const originalById = new Map(originalCoins.map(c => [c.id, c]));
  const originalGetPrice = window.MasrouriPrices?.getPrice?.bind(window.MasrouriPrices);

  let loaded = false;
  let refreshTimer = null;

  function normalizeProduct(row) {
    const old = originalById.get(row.id);
    const category = row.category || "coin";
    const title = row.title || old?.name || row.id;

    return {
      ...old,
      id: row.id,
      name: title,
      title,
      category,
      type: category === "coin"
        ? (old?.type || "سکه")
        : (categories[category] || "سایر محصولات"),
      weight: Number(row.weight) || 0,
      assay: Number(row.assay ?? old?.assay ?? 900),
      image: row.image || old?.image || "",
      description: row.description || "",
      price: row.price == null ? null : Number(row.price),
      price_mode: row.price_mode || "auto",
      is_active: row.is_active !== false,
      display_order: Number(row.display_order) || 0
    };
  }

  function getPrice(product) {
    if (product.price_mode === "manual" && product.price > 0) {
      return {
        price: product.price,
        stale: false,
        basis: "قیمت ثبت‌شده توسط مدیریت"
      };
    }

    if (product.category === "coin" && originalGetPrice) {
      return originalGetPrice(product);
    }

    return null;
  }

  if (window.MasrouriPrices) {
    window.MasrouriPrices.getPrice = getPrice;
  }

  function renderProducts(list = coins) {
    const grid = $("coinGrid");
    if (!grid) return;

    if (!list.length) {
      grid.innerHTML = '<div class="empty">محصول فعالی برای نمایش وجود ندارد.</div>';
      $("resultsCount").textContent = "۰ محصول";
      return;
    }

    grid.innerHTML = list.map(product => {
      const price = getPrice(product);
      const image = product.image
        ? `<img src="${escapeHTML(product.image)}" alt="${escapeHTML(product.name)}"
             loading="lazy"
             onerror="this.style.display='none';this.nextElementSibling.style.display='grid'">`
        : "";

      const qrTarget = location.origin + location.pathname +
        "?code=" + encodeURIComponent(product.id);

      const qr = "https://api.qrserver.com/v1/create-qr-code/" +
        "?size=180x180&margin=8&data=" + encodeURIComponent(qrTarget);

      const weight = Number(product.weight) || 0;

      return `
        <article class="card">
          <div class="card-top">
            <div class="coin-photo">
              ${image}
              <div class="coin-fallback" style="${product.image ? "" : "display:grid"}">
                ${escapeHTML(categories[product.category] || "محصول")}
              </div>
            </div>
            <div class="card-info">
              <h3>${escapeHTML(product.name)}</h3>
              <span class="serial">${escapeHTML(product.id)}</span>
              <div class="spec">
                ${weight > 0 ? `وزن: ${weightText(weight)} گرم` : "وزن: ثبت نشده"}
                <br>عیار: ${number(product.assay)}
                <br>نوع: ${escapeHTML(product.type)}
                <br>${escapeHTML(getLocalStatus(product))}
              </div>
              ${product.description
                ? `<div class="spec">${escapeHTML(product.description)}</div>`
                : ""}
              <div class="coin-price">
                <strong>${price ? number(price.price) + " تومان" : "قیمت در دسترس نیست"}</strong>
                <small>${price ? escapeHTML(price.basis || "") : "قیمت معتبر ثبت نشده است"}</small>
              </div>
            </div>
          </div>
          <div class="card-bottom">
            <div>
              <a href="${escapeHTML(qrTarget)}">
                <img class="qr" src="${escapeHTML(qr)}" alt="QR" loading="lazy">
              </a>
              <div class="qr-text">QR اختصاصی</div>
            </div>
            <button class="btn" onclick="showCoin('${escapeHTML(product.id)}',true)">
              شناسنامه محصول
            </button>
            <label class="compare-check">
              <input type="checkbox"
                ${selectedCompare.includes(product.id) ? "checked" : ""}
                onchange="toggleCompare('${escapeHTML(product.id)}',this.checked)">
              مقایسه
            </label>
          </div>
        </article>`;
    }).join("");

    $("resultsCount").textContent = number(list.length) + " محصول";
    $("coinMetric").textContent = number(coins.length);
  }

  function applyProductFilters() {
    const term = $("coinSearch")?.value.trim().toLowerCase() || "";
    const type = $("coinTypeFilter")?.value || "همه";

    const filtered = coins.filter(product => {
      const matchesType = type === "همه" || product.type === type;
      const text = `${product.name} ${product.id} ${product.description}`.toLowerCase();
      return matchesType && text.includes(term);
    });

    renderProducts(filtered);
  }

  function updateFilterOptions() {
    const select = $("coinTypeFilter");
    if (!select) return;

    const current = select.value;
    select.innerHTML = '<option value="همه">همه محصولات</option>';

    [...new Set(coins.map(p => p.type))].forEach(type => {
      const option = document.createElement("option");
      option.value = type;
      option.textContent = type;
      select.appendChild(option);
    });

    select.value = [...select.options].some(o => o.value === current)
      ? current
      : "همه";
  }

  function showProduct(id, updateURL = false) {
    const product = findCoin(id);

    if (!product) {
      $("lookupMessage").textContent = "شناسه محصول پیدا نشد.";
      return;
    }

    const price = getPrice(product);
    const weight = Number(product.weight) || 0;

    $("detailTitle").textContent = product.name;
    $("detailPhoto").innerHTML = product.image
      ? `<img class="detail-photo" src="${escapeHTML(product.image)}"
          alt="${escapeHTML(product.name)}"
          onerror="this.style.display='none'">`
      : "";

    $("detailGrid").innerHTML = `
      <div class="detail-item"><small>نام محصول</small><strong>${escapeHTML(product.name)}</strong></div>
      <div class="detail-item"><small>شناسه</small><strong>${escapeHTML(product.id)}</strong></div>
      <div class="detail-item"><small>وزن</small><strong>${weight > 0 ? weightText(weight) + " گرم" : "ثبت نشده"}</strong></div>
      <div class="detail-item"><small>عیار</small><strong>${number(product.assay)}</strong></div>
      <div class="detail-item"><small>دسته‌بندی</small><strong>${escapeHTML(product.type)}</strong></div>
      <div class="detail-item"><small>قیمت</small><strong>${price ? number(price.price) + " تومان" : "در دسترس نیست"}</strong></div>
      <div class="detail-item"><small>وضعیت</small><strong>فعال در سامانه</strong></div>
    `;

    $("detail").classList.add("visible");
    $("serialInput").value = product.id;
    $("lookupMessage").textContent = "شناسنامه " + product.name + " نمایش داده شد.";

    if (updateURL) {
      history.pushState({ productId: product.id }, "", "?code=" + encodeURIComponent(product.id));
    }

    $("detailArea").scrollIntoView({ behavior: "smooth" });
  }

  function renderProductComparison() {
    const chosen = coins.filter(p => selectedCompare.includes(p.id));

    if (!chosen.length) {
      $("compareResult").textContent = "هنوز محصولی برای مقایسه انتخاب نشده است.";
      return;
    }

    $("compareResult").innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>مشخصات</th>${chosen.map(p => `<th>${escapeHTML(p.name)}</th>`).join("")}</tr></thead>
          <tbody>
            <tr><td>شناسه</td>${chosen.map(p => `<td>${escapeHTML(p.id)}</td>`).join("")}</tr>
            <tr><td>وزن</td>${chosen.map(p => `<td>${Number(p.weight) > 0 ? weightText(p.weight) + " گرم" : "ثبت نشده"}</td>`).join("")}</tr>
            <tr><td>عیار</td>${chosen.map(p => `<td>${number(p.assay)}</td>`).join("")}</tr>
            <tr><td>نوع</td>${chosen.map(p => `<td>${escapeHTML(p.type)}</td>`).join("")}</tr>
            <tr><td>قیمت</td>${chosen.map(p => {
              const price = getPrice(p);
              return `<td>${price ? number(price.price) + " تومان" : "ثبت نشده"}</td>`;
            }).join("")}</tr>
          </tbody>
        </table>
      </div>`;
  }

  // جایگزینی توابع عمومی صفحه
  window.renderCoins = renderProducts;
  window.applyFilters = applyProductFilters;
  window.showCoin = showProduct;
  window.renderCompare = renderProductComparison;

  async function loadCatalog() {
    try {
      const { data, error } = await db
        .from("coin_admin")
        .select("*");

      if (error) throw error;
      if (!Array.isArray(data)) throw new Error("پاسخ دیتابیس معتبر نیست.");

      const active = data
        .filter(row => row.is_active !== false)
        .sort((a, b) =>
          (Number(a.display_order) || 0) - (Number(b.display_order) || 0)
        )
        .map(normalizeProduct);

      coins.splice(0, coins.length, ...active);

      selectedCompare = selectedCompare.filter(id =>
        coins.some(p => p.id === id)
      );

      write("masrouri-compare", selectedCompare);
      updateFilterOptions();
      renderProducts();
      renderProductComparison();

      const params = new URLSearchParams(location.search);
      const requested = params.get("code") || params.get("id");

      if (requested && findCoin(requested)) {
        showProduct(requested, false);
      }

      loaded = true;
      console.info("MASROURI catalog loaded:", coins.length);

    } catch (error) {
      console.error("MASROURI catalog error:", error);
      if (!loaded) renderProducts();
    }
  }

  $("coinSearch")?.addEventListener("input", applyProductFilters);
  $("coinTypeFilter")?.addEventListener("change", applyProductFilters);

  $("resetFilters")?.addEventListener("click", () => {
    $("coinSearch").value = "";
    $("coinTypeFilter").value = "همه";
    applyProductFilters();
  });

  // همگام‌سازی اولیه
  await loadCatalog();

  // همگام‌سازی دوره‌ای
  refreshTimer = setInterval(loadCatalog, REFRESH_INTERVAL);

  // همگام‌سازی لحظه‌ای
  db.channel("masrouri-public-catalog")
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "coin_admin"
    }, loadCatalog)
    .subscribe();

  window.MasrouriCatalog = {
    reload: loadCatalog,
    getProducts: () => [...coins]
  };
})();
