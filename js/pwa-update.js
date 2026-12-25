(function () {
  // Native installs get offline files and updates from the app package.
  if (window.Capacitor?.isNativePlatform?.() || !("serviceWorker" in navigator)) return;

  const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;
  let waitingWorker = null;
  let refreshing = false;
  // A first visit to /52/beta/ may be controlled by the parent /52/ worker.
  const workerUrl = new URL("./service-worker.js", location.href).href;
  const hasOwnController = () => navigator.serviceWorker.controller?.scriptURL === workerUrl;
  let controlled = hasOwnController();
  let updatePrompt = null;

  function createUpdatePrompt() {
    if (updatePrompt) return updatePrompt;

    const prompt = document.createElement("div");
    prompt.setAttribute("role", "status");
    prompt.setAttribute("aria-live", "polite");
    prompt.style.position = "fixed";
    prompt.style.left = "16px";
    prompt.style.right = "16px";
    prompt.style.bottom = "calc(18px + env(safe-area-inset-bottom, 0px))";
    prompt.style.zIndex = "99999";
    prompt.style.display = "none";
    prompt.style.alignItems = "center";
    prompt.style.justifyContent = "space-between";
    prompt.style.gap = "12px";
    prompt.style.padding = "12px 14px";
    prompt.style.marginInline = "auto";
    prompt.style.maxWidth = "420px";
    prompt.style.borderRadius = "14px";
    prompt.style.background = "#183b65";
    prompt.style.boxShadow = "0 5px #0b2844";
    prompt.style.color = "#fffef8";
    prompt.style.fontFamily = "inherit";

    const text = document.createElement("span");
    text.textContent = "New version available";
    text.style.fontSize = "17px";
    text.style.fontWeight = "550";
    text.style.letterSpacing = "0";

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Update";
    button.style.border = "0";
    button.style.borderRadius = "10px";
    button.style.padding = "10px 14px";
    button.style.background = "#ffcf45";
    button.style.color = "#183b65";
    button.style.fontFamily = "inherit";
    button.style.fontSize = "16px";
    button.style.fontWeight = "600";
    button.style.letterSpacing = "0";
    button.addEventListener("click", () => {
      if (!waitingWorker) return;
      button.disabled = true;
      button.textContent = "Updating";
      waitingWorker.postMessage({ type: "SKIP_WAITING", confirmed: true });
    });

    prompt.append(text, button);
    document.body.appendChild(prompt);
    updatePrompt = prompt;
    return prompt;
  }

  function showUpdatePrompt(worker) {
    waitingWorker = worker;
    const prompt = createUpdatePrompt();
    prompt.style.display = "flex";
  }

  function watchRegistration(registration) {
    if (registration.waiting && hasOwnController()) {
      showUpdatePrompt(registration.waiting);
    }

    registration.addEventListener("updatefound", () => {
      const newWorker = registration.installing;
      if (!newWorker) return;

      newWorker.addEventListener("statechange", () => {
        if (newWorker.state === "installed" && hasOwnController()) {
          showUpdatePrompt(newWorker);
        }
      });
    });

    window.setInterval(() => {
      registration.update().catch(() => {});
    }, UPDATE_CHECK_INTERVAL_MS);
  }

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    // The first offline install also claims this client. Do not interrupt a run.
    if (!controlled) { controlled = hasOwnController(); return; }
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js", {updateViaCache:"none"})
      .then((registration) => {
        watchRegistration(registration);
        return registration.update();
      })
      .catch(() => {});
  });
}());
