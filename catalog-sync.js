
"use strict";

/*
  MASROURI COIN
  اتصال کاتالوگ سایت عمومی به پنل مدیریت Supabase
*/

(async function MasrouriCatalogSync() {
  const SUPABASE_URL = "https://votfgccikwehvynbhhtx.supabase.co";
  const SUPABASE_KEY = "sb_publishable_qdF5kDrXd2TVZIGhJiXmzA_5EL7TVw-";
  const BUCKET = "product-images";
  const REFRESH_INTERVAL = 60000;

  const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
  );

  const $ = id => document.getElementById(id);

  const escapeHTML = value =>
    String(value ?? "").replace(/[&<>"']/g, ch => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[ch]));

  const formatNumber = value =>
    new Intl.NumberFormat("fa-IR").format(
      Number(value) || 0
    );

  const formatWeight = value =>
    new Intl.NumberFormat("fa-IR", {
      maximumFractionDigits: 3
    }).format(Number(value) || 0);

  const categoryLabels = {
    coin: "سکه",
    bar: "شمش",
    parsian: "پارسیان",
    other: "سایر محصولات"
  };

  const originalCoins = [...coins];
  const originalById = new Map(
    originalCoins.map(item => [item.id, item])
  );

  const originalGetPrice =
    window.MasrouriPrices?.getPrice?.bind(window.MasrouriPrices);

  let catalogLoaded = false;

  // دسترسی فایل قیمت به شناسه محصولات
  window.findCoin = id => findCoin(id);

  // قیمت دستی ثبت‌شده در پنل مدیریت اولویت دارد.
  if (window.MasrouriPrices) {
    window.MasrouriPrices.getPrice = function (product) {
      if (!product) return null;

      if (
        product.price_mode === "manual" &&
        Number(product.price) > 0
      ) {
        return {
          price: Number(product.price),
          stale: false,
          basis: "قیمت ثبت‌شده توسط مدیریت"
        };
      }

      if (originalGetPrice && product.category === "coin") {
        return originalGetPrice(product);
      }

      return null;
    };
  }

  function getProductImage(product) {
    return product.image || "";
  }

  function getProductType(category, oldProduct) {
    if (category === "coin") {
      return oldProduct?.type || "سکه";
    }

    return categoryLabels[category] || "سایر محصولات";
  }

  function convertProduct(row) {
    const oldProduct = originalById.get(row.id);
    const category = row.category || "coin";

    return {
      ...oldProduct,

      id: row.id,
      name: row.title || oldProduct?.name || row.id,
      title: row.title || oldProduct?.name || row.id,

      category,
      type: getProductType(category, oldProduct),

      weight: formatWeight(row.weight),
      assay: Number(row.assay ?? oldProduct?.assay ?? 900),

      image: getProductImage(row),
      description: row.description || "",

      price:
        row.price === null || row.price === undefined
          ? null
          : Number(row.price),

      price_mode: row.price_mode || "auto",
      is_active: row.is_active !== false,
      display_order: Number(row.display_order) || 0
    };
  }

  function updateFilterOptions() {
    const select = $("coinTypeFilter");
    if (!select) return;

    const currentValue = select.value;

    select.innerHTML =
      '<option value="همه">همه محصولات</option>';

    const types = [...new Set(
      coins.map(product => product.type)
    )];

    types.forEach(type => {
      const option = document.createElement("option");
      option.value = type;
      option.textContent = type;
      select.appendChild(option);
    });

    if (types.includes(currentValue)) {
      select.value = currentValue;
    } else {
      select.value = "همه";
    }
  }

  function getPrice(product) {
    return window.MasrouriPrices?.getPrice?.(product) || null;
  }

  function renderCatalog(list = coins) {
    const grid = $("coinGrid");
    if (!grid) return;

    if (!list.length) {
      grid.innerHTML =
        '<div class="empty">در حال حاضر محصول فعالی برای نمایش وجود ندارد.</div>';

      $("resultsCount").textContent = "۰ محصول";
      return;
    }

    grid.innerHTML = list.map(product => {
      const price = getPrice(product);
      const weight = Number(product.weight) || 0;
      const assay = Number(product.assay ?? 900);

      const image = product.image
        ? `<img src="${escapeHTML(product.image)}"
             alt="${escapeHTML(product.name)}"
             loading="lazy"
             onerror="this.style.display='none';this.nextElementSibling.style.display='grid'">`
        : "";

      const fallbackText =
        categoryLabels[product.category] || "محصول";

      const qrTarget =
        location.origin +
        location.pathname +
        "?code=" +
        encodeURIComponent(product.id);

      const qr =
        "https://api.qrserver.com/v1/create-qr-code/" +
        "?size=180x180&margin=8&data=" +
        encodeURIComponent(qrTarget);

      const status = getLocalStatus(product);

      return `
        <article class="card">
          <div class="card-top">

            <div class="coin-photo">
              ${image}
              <div class="coin-fallback"
                   style="${product.image ? "" : "display:grid"}">
                ${escapeHTML(fallbackText)}
              </div>
            </div>

            <div class="card-info">
              <h3>${escapeHTML(product.name)}</h3>

              <span class="serial">
                ${escapeHTML(product.id)}
              </span>

              <div class="spec">
                ${weight > 0
                  ? `وزن: ${formatWeight(weight)} گرم`
                  : "وزن: ثبت نشده"}
                <br>
                عیار: ${formatNumber(assay)}
                <br>
                دسته‌بندی: ${escapeHTML(product.type)}
                <br>
                ${escapeHTML(status)}
              </div>

              ${
                product.description
                  ? `<div class="spec">${escapeHTML(product.description)}</div>`
                  : ""
              }

              <div class="coin-price">
                <strong>
                  ${price
                    ? formatNumber(price.price) + " تومان"
                    : "قیمت در دسترس نیست"}
                </strong>

                <small>
                  ${price
                    ? escapeHTML(price.basis)
                    : "قیمت معتبر ثبت نشده است"}
                </small>
              </div>
            </div>
          </div>

          <div class="card-bottom">
            <div>
              <a href="${escapeHTML(qrTarget)}">
                <img class="qr"
                     src="${escapeHTML(qr)}"
                     alt="QR ${escapeHTML(product.name)}"
                     loading="lazy">
              </a>
              <div class="qr-text">QR اختصاصی</div>
            </div>

            <button class="btn"
              onclick="showCoin('${escapeHTML(product.id)}',true)">
              شناسنامه محصول
            </button>

            <label class="compare-check">
              <input type="checkbox"
                ${selectedCompare.includes(product.id) ? "checked" : ""}
                onchange="toggleCompare('${escapeHTML(product.id)}',this.checked)">
              مقایسه
            </label>
          </div>
        </article>
      `;
    }).join("");

    $("resultsCount").textContent =
      formatNumber(list.length) + " محصول";

    $("coinMetric").textContent =
      formatNumber(coins.length);

    const metricLabel =
      $("coinMetric")?.parentElement?.querySelector("em");

    if (metricLabel) {
      metricLabel.textContent = "محصول فعال";
    }
  }

  function applyCatalogFilters() {
    const term = $("coinSearch")?.value
      .trim()
      .toLowerCase() || "";

    const type = $("coinTypeFilter")?.value || "همه";

    const filtered = coins.filter(product => {
      const matchesType =
        type === "همه" || product.type === type;

      const searchable =
        `${product.name} ${product.id} ${product.description || ""}`
          .toLowerCase();

      return matchesType && searchable.includes(term);
    });

    renderCatalog(filtered);
  }

  function renderProductDetails(id, updateURL = false) {
    const product = findCoin(id);

    if (!product) {
      $("lookupMessage").textContent =
        "شناسه محصول موردنظر پیدا نشد.";
      return;
    }

    const price = getPrice(product);
    const weight = Number(product.weight) || 0;
    const assay = Number(product.assay ?? 900);

    $("detailTitle").textContent = product.name;

    $("detailPhoto").innerHTML = product.image
      ? `<img class="detail-photo"
           src="${escapeHTML(product.image)}"
           alt="${escapeHTML(product.name)}">`
      : "";

    $("detailGrid").innerHTML = `
      <div class="detail-item">
        <small>نام محصول</small>
        <strong>${escapeHTML(product.name)}</strong>
      </div>

      <div class="detail-item">
        <small>شناسه اختصاصی</small>
        <strong>${escapeHTML(product.id)}</strong>
      </div>

      <div class="detail-item">
        <small>وزن</small>
        <strong>
          ${weight > 0 ? formatWeight(weight) + " گرم" : "ثبت نشده"}
        </strong>
      </div>

      <div class="detail-item">
        <small>عیار</small>
        <strong>${formatNumber(assay)}</strong>
      </div>

      <div class="detail-item">
        <small>دسته‌بندی</small>
        <strong>${escapeHTML(product.type)}</strong>
      </div>

      <div class="detail-item">
        <small>قیمت</small>
        <strong>
          ${price
            ? formatNumber(price.price) + " تومان"
            : "در دسترس نیست"}
        </strong>
      </div>

      <div class="detail-item">
        <small>وضعیت</small>
        <strong>فعال در سامانه</strong>
      </div>
    `;

    $("detail").classList.add("visible");
    $("serialInput").value = product.id;

    $("lookupMessage").textContent =
      "شناسنامه " + product.name + " نمایش داده شد.";

    if (updateURL) {
      history.pushState(
        { productId: product.id },
        "",
        "?code=" + encodeURIComponent(product.id)
      );
    }

    $("detailArea").scrollIntoView({
      behavior: "smooth"
    });
  }

  function renderProductComparison() {
    const chosen = coins.filter(product =>
      selectedCompare.includes(product.id)
    );

    if (!chosen.length) {
      $("compareResult").textContent =
        "هنوز محصولی برای مقایسه انتخاب نشده است.";
      return;
    }

    $("compareResult").innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>مشخصات</th>
              ${chosen.map(p =>
                `<th>${escapeHTML(p.name)}</th>`
              ).join("")}
            </tr>
          </thead>

          <tbody>
            <tr>
              <td>شناسه</td>
              ${chosen.map(p =>
                `<td>${escapeHTML(p.id)}</td>`
              ).join("")}
            </tr>

            <tr>
              <td>وزن</td>
              ${chosen.map(p =>
                `<td>${Number(p.weight) > 0
                  ? formatWeight(p.weight) + " گرم"
                  : "ثبت نشده"}</td>`
              ).join("")}
            </tr>

            <tr>
              <td>عیار</td>
              ${chosen.map(p =>
                `<td>${formatNumber(p.assay ?? 900)}</td>`
              ).join("")}
            </tr>

            <tr>
              <td>دسته‌بندی</td>
              ${chosen.map(p =>
                `<td>${escapeHTML(p.type)}</td>`
              ).join("")}
            </tr>

            <tr>
              <td>قیمت</td>
              ${chosen.map(p => {
                const price = getPrice(p);
                return `<td>${price
                  ? formatNumber(price.price) + " تومان"
                  : "ثبت نشده"}</td>`;
              }).join("")}
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  // جایگزینی نمایشگرهای قبلی با نسخه پویا
  window.renderCoins = renderCatalog;
  window.applyFilters = applyCatalogFilters;
  window.showCoin = renderProductDetails;
  window.renderCompare = renderProductComparison;

  async function loadCatalog() {
    try {
      const { data, error } = await db
        .from("coin_admin")
        .select("*");

      if (error) throw error;

      if (!Array.isArray(data)) {
        throw new Error("اطلاعات دریافتی معتبر نیست.");
      }

      const activeProducts = data
        .filter(row => row.is_active !== false)
        .sort((a, b) => {
          const order =
            (Number(a.display_order) || 0) -
            (Number(b.display_order) || 0);

          return order || String(a.title || "")
            .localeCompare(String(b.title || ""));
        })
        .map(convertProduct);

      coins.splice(0, coins.length, ...activeProducts);

      selectedCompare = selectedCompare.filter(id =>
        coins.some(product => product.id === id)
      );

      write("masrouri-compare", selectedCompare);

      updateFilterOptions();
      renderCatalog();
      renderProductComparison();

      const params = new URLSearchParams(location.search);
      const requestedId =
        params.get("code") || params.get("id");

      if (requestedId && findCoin(requestedId)) {
        renderProductDetails(requestedId, false);
      }

      catalogLoaded = true;

      console.info(
        "MASROURI COIN catalog loaded:",
        coins.length
      );

      window.dispatchEvent(
        new CustomEvent("masrouri-catalog-updated")
      );

    } catch (error) {
      console.error(
        "MASROURI COIN catalog error:",
        error.message || error
      );

      if (!catalogLoaded) {
        renderCatalog();
      }
    }
  }

  $("coinSearch")?.addEventListener(
    "input",
    applyCatalogFilters
  );

  $("coinTypeFilter")?.addEventListener(
    "change",
    applyCatalogFilters
  );

  $("resetFilters")?.addEventListener("click", () => {
    $("coinSearch").value = "";
    $("coinTypeFilter").value = "همه";
    applyCatalogFilters();
  });

  // همگام‌سازی اولیه
  await loadCatalog();

  // دریافت تغییرات جدید از پایگاه داده
  setInterval(loadCatalog, REFRESH_INTERVAL);

  // تلاش برای به‌روزرسانی لحظه‌ای در صورت فعال بودن Realtime
  try {
    db.channel("masrouri-public-catalog")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "coin_admin"
        },
        loadCatalog
      )
      .subscribe();
  } catch (error) {
    console.warn("Realtime در دسترس نیست؛ همگام‌سازی دوره‌ای فعال است.");
  }

  window.MasrouriCatalog = {
    reload: loadCatalog,
    getProducts: () => [...coins]
  };

})();
