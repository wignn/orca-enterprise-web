"use client";

import { useState } from "react";
import { IconDownload } from "@tabler/icons-react";
import { RELEASE_INFO, WORKSPACES } from "@/lib/symbols";

export function DesktopDownload() {
  const [activeKey, setActiveKey] = useState(WORKSPACES[0].key);
  const [copied, setCopied] = useState<"idle" | "done" | "manual">("idle");
  const active = WORKSPACES.find((w) => w.key === activeKey) ?? WORKSPACES[0];

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(RELEASE_INFO.verifyCommand);
      setCopied("done");
    } catch {
      setCopied("manual");
    }
    window.setTimeout(() => setCopied("idle"), 2000);
  }

  return (
    <section
      className="tv-band tv-desktop-sec"
      id="desktop"
      aria-labelledby="desktop-title"
    >
      <div className="tv-desktop-top">
        <div className="tv-desktop-intro">
          <h2 id="desktop-title">Orca for Desktop</h2>
          <p className="tv-desktop-lead">
            Native Rust terminal built on egui and eframe with no Electron or
            WebView overhead. Local state stays in SQLite, credentials stay in
            the OS keyring, and every release is signed with Minisign.
          </p>

          <dl className="tv-spec-strip">
            <div>
              <dt>Runtime</dt>
              <dd>Rust + egui</dd>
            </div>
            <div>
              <dt>Release</dt>
              <dd className="tv-tabnum">
                v{RELEASE_INFO.version} · {RELEASE_INFO.platform}
              </dd>
            </div>
            <div>
              <dt>Verification</dt>
              <dd>Minisign + SHA-256</dd>
            </div>
          </dl>
        </div>

        <div
          className="tv-release-panel"
          id="download"
          style={{ scrollMarginTop: 80 }}
        >
          <div className="tv-release-head">
            <h3>Download ORCA Enterprise</h3>
            <span className="tv-release-ver tv-tabnum">
              v{RELEASE_INFO.version}
            </span>
          </div>

          <div className="tv-release-primary">
            <a
              className="tv-btn-solid"
              href={RELEASE_INFO.latestReleaseUrl}
              target="_blank"
              rel="noreferrer"
            >
              <IconDownload size={17} aria-hidden />
              Download Installer (.exe)
            </a>
            <code className="tv-release-file">{RELEASE_INFO.installerFile}</code>
            <p className="tv-release-note">
              User-mode NSIS installer with bundled Live TV sidecars and signed
              in-app updates.
            </p>
          </div>

          <div className="tv-release-alt">
            <div>
              <strong>Portable Archive</strong>
              <code className="tv-release-file">
                {RELEASE_INFO.portableFile}
              </code>
            </div>
            <a
              className="tv-btn-outline"
              href={RELEASE_INFO.latestReleaseUrl}
              target="_blank"
              rel="noreferrer"
            >
              Download .zip
            </a>
          </div>

          <div className="tv-release-foot">
            <div className="tv-release-links">
              <div className="tv-release-link-group">
                <a
                  href={RELEASE_INFO.latestReleaseUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub Releases
                </a>
                <a
                  href={RELEASE_INFO.changelogUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Changelog
                </a>
              </div>
              <span>SHA256SUMS.txt &amp; .sig included</span>
            </div>

            <details className="tv-verify-details">
              <summary>
                <span>Verify signature locally (Minisign)</span>
                <span className="tv-verify-plus" aria-hidden="true">
                  +
                </span>
              </summary>
              <div className="tv-verify-body">
                <code className="tv-verify-cmd">
                  {RELEASE_INFO.verifyCommand}
                </code>
                <button
                  type="button"
                  className="tv-btn-outline tv-verify-copy"
                  onClick={copyCommand}
                >
                  {copied === "done"
                    ? "Copied"
                    : copied === "manual"
                      ? "Select & copy"
                      : "Copy"}
                </button>
              </div>
            </details>
          </div>
        </div>
      </div>

      <div className="tv-ws-section">
        <div
          className="tv-ws-bar"
          role="tablist"
          aria-label="Desktop workspaces"
        >
          {WORKSPACES.map((ws) => (
            <button
              key={ws.key}
              type="button"
              role="tab"
              aria-selected={activeKey === ws.key}
              className="tv-ws-tab-btn"
              onClick={() => setActiveKey(ws.key)}
            >
              <span className="tv-ws-key">{ws.key}</span>
              <span>{ws.name}</span>
            </button>
          ))}
        </div>

        <div className="tv-ws-detail" role="tabpanel">
          <div className="tv-ws-summary">
            <div className="tv-ws-summary-head">
              <h3>{active.name}</h3>
              <span className="tv-ws-shortcut">{active.shortcut}</span>
            </div>
            <p>{active.description}</p>
          </div>

          <ul className="tv-ws-caps">
            {active.capabilities.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
