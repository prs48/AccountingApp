(function () {
    window.App = window.App || {};

    const TOAST_TIMEOUT = 4500;
    let container;

    function varZ(name) {
        return (
            getComputedStyle(document.documentElement)
                .getPropertyValue("--" + name)
                .trim() || "9000"
        );
    }

    function ensure() {
        if (container) return;

        container = document.getElementById("toast-container");

        if (!container) {
            container = document.createElement("div");
            container.id = "toastContainer";
            document.body.appendChild(container);
        }

        container.className = "app-toast-container";

        Object.assign(container.style, {
            position: "fixed",
            right: "16px",
            bottom: "16px",
            zIndex: varZ("z-toast"),
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            pointerEvents: "none"
        });
    }

    function show(message, type = "info", timeout = TOAST_TIMEOUT) {
    ensure();

    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;

    container.appendChild(el);

    // Trigger animation after insertion
    requestAnimationFrame(() => {
        el.classList.add("show");
    });

    setTimeout(() => {
        el.classList.remove("show");

        setTimeout(() => {
            el.remove();
        }, 350); // match CSS transition
    }, timeout);

    return el;
}
    // function show(message, type = "info", timeout = TOAST_TIMEOUT) {
    //     ensure();

    //     const el = document.createElement("div");
    //     el.className = `toast ${type}`;
    //     el.textContent = message;

    //     Object.assign(el.style, {
    //         opacity: "1",
    //         transition: "opacity 0.3s ease",
    //         background: "#fff",
    //         color: "#1f2937",
    //         padding: "10px 14px",
    //         borderRadius: "8px",
    //         boxShadow: "0 6px 24px rgba(2,6,23,0.12)",
    //         borderLeft: "4px solid #3b82f6",
    //         fontSize: "14px",
    //         pointerEvents: "auto"
    //     });

    //     // Optional colors based on toast type
    //     switch (type) {
    //         case "success":
    //             el.style.borderLeftColor = "#22c55e";
    //             break;
    //         case "error":
    //             el.style.borderLeftColor = "#ef4444";
    //             break;
    //         case "warning":
    //             el.style.borderLeftColor = "#f59e0b";
    //             break;
    //         default:
    //             el.style.borderLeftColor = "#3b82f6";
    //     }

    //     container.appendChild(el);

    //     setTimeout(() => {
    //         el.style.opacity = "0";
    //         setTimeout(() => {
    //             el.remove();
    //         }, 300);
    //     }, timeout);

    //     return el;
    // }

    window.App.toast = {
        success: (msg, timeout) => show(msg, "success", timeout),
        error: (msg, timeout) => show(msg, "error", timeout),
        warning: (msg, timeout) => show(msg, "warning", timeout),
        info: (msg, timeout) => show(msg, "info", timeout)
    };
})();