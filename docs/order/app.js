// Direct orders: builds an email the buyer sends himself. No server, no third-party checkout needed.
// Items and prices live in ORDER_ITEMS (docs/offers.js). card = optional card checkout for the same item.
(function () {
  var $ = function (id) { return document.getElementById(id); }, TO = "premiumproducts.me@gmail.com", sel = $("item");
  Object.keys(ORDER_ITEMS).forEach(function (k) { var o = document.createElement("option"); o.value = k; o.textContent = ORDER_ITEMS[k].name + " · " + ORDER_ITEMS[k].price; sel.appendChild(o); });
  var want = new URLSearchParams(location.search).get("item");
  if (want && Object.prototype.hasOwnProperty.call(ORDER_ITEMS, want)) sel.value = want;
  function show() {
    var it = ORDER_ITEMS[sel.value]; $("sum").textContent = "";
    var b = document.createElement("b"); b.textContent = it.price; $("sum").append(b, document.createElement("br"), it.what);
    $("card").hidden = !it.card; if (it.card) $("cardLink").href = it.card; else $("cardLink").removeAttribute("href");
    $("pv").hidden = true; $("msg").textContent = "";
  }
  function text() {
    var it = ORDER_ITEMS[sel.value], v = function (i) { return $(i).value.trim() || "-"; };
    return ["Order: " + it.name, "Price shown: " + it.price, "Name: " + v("name"), "Business: " + v("biz"), "Country: " + v("country"), "", "Details:", v("note")].join("\n");
  }
  function valid() {
    if ($("name").value.trim()) return true;
    $("msg").textContent = "Add your name so we know who to reply to."; $("name").focus(); return false;
  }
  function reveal() { $("preview").textContent = text(); $("pv").hidden = false; }
  $("f").addEventListener("submit", function (e) {
    e.preventDefault(); if (!valid()) return; reveal();
    $("msg").textContent = "Your email app should open now. The order is only placed when you press send there.";
    location.href = "mailto:" + TO + "?subject=" + encodeURIComponent("Order: " + ORDER_ITEMS[sel.value].name) + "&body=" + encodeURIComponent(text().replace(/\n/g, "\r\n"));
  });
  $("copy").addEventListener("click", function () {
    if (!valid()) return; reveal();
    var ok = function () { $("msg").textContent = "Copied. Paste it into an email to " + TO + "."; }, no = function () { $("msg").textContent = "Copy the text below into an email to " + TO + "."; };
    if (navigator.clipboard) navigator.clipboard.writeText(text()).then(ok, no); else no();
  });
  sel.addEventListener("change", show); show();
})();
