import { useState } from "react";

export default function TitleBar() {
  const [hovered, setHovered] = useState(null);

  const sendIpc = (channel) => {
    if (window.electronAPI && typeof window.electronAPI.send === "function") {
      window.electronAPI.send(channel);
    }
  };

  const baseBg = "bg-[#1a2433]";
  const buttonSize = "w-6 h-6";
  const iconSize = "w-3.5 h-3.5";
  const hoverBg = "bg-[#2e3a53]";
  const closeHoverBg = "bg-[#e55353]";

  return (
    <div
      className={`flex items-center justify-between px-3 py-1 select-none ${baseBg} border-b border-[#2f3a52]`}
      style={{ WebkitAppRegion: "drag", userSelect: "none" }}
    >
      {/* logo */}
      <div className="flex items-center" style={{ WebkitAppRegion: "drag" }}>
        <img
          src="/logo.png"
          alt="computerization logo"
          className="h-6 w-6 rounded-sm"
          draggable={false}
        />
      </div>

      {/* window controls */}
      <div className="flex items-center space-x-2">
        {/* minimize */}
        <button
          aria-label="minimize"
          onClick={() => sendIpc("window-minimize")}
          onMouseEnter={() => setHovered("minimize")}
          onMouseLeave={() => setHovered(null)}
          className={`flex items-center justify-center rounded-full transition-colors duration-200 ${
            hovered === "minimize" ? hoverBg : "bg-transparent"
          } ${buttonSize}`}
          style={{ WebkitAppRegion: "no-drag" }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className={`${iconSize} stroke-white`}
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="6" y1="12" x2="18" y2="12" />
          </svg>
        </button>

        {/* maximize */}
        <button
          aria-label="maximize"
          onClick={() => sendIpc("window-maximize")}
          onMouseEnter={() => setHovered("maximize")}
          onMouseLeave={() => setHovered(null)}
          className={`flex items-center justify-center rounded-full transition-colors duration-200 ${
            hovered === "maximize" ? hoverBg : "bg-transparent"
          } ${buttonSize}`}
          style={{ WebkitAppRegion: "no-drag" }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className={`${iconSize} stroke-white`}
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="6" y="6" width="12" height="12" />
          </svg>
        </button>

        {/* close */}
        <button
          aria-label="close"
          onClick={() => sendIpc("window-close")}
          onMouseEnter={() => setHovered("close")}
          onMouseLeave={() => setHovered(null)}
          className={`flex items-center justify-center rounded-full transition-colors duration-200 ${
            hovered === "close" ? closeHoverBg : "bg-transparent"
          } ${buttonSize}`}
          style={{ WebkitAppRegion: "no-drag" }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className={`${iconSize} stroke-white`}
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </div>
  );
}
