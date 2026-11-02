"use client";

import ReactMarkdown from "react-markdown";
import { useState } from "react";

export default function ChatBubble({ text, sender, originalText }) {
  const [showOriginal, setShowOriginal] = useState(false);
  const hasAlt = typeof originalText === "string" && originalText.trim() && originalText !== text;
  return (
    <div
      className={`chat-bubble-row ${sender === "bot" ? "align-left" : "align-right"
        }`}
    >
      <div
        className={`chat-bubble ${sender === "bot" ? "chat-bubble-bot" : "chat-bubble-user"
          }`}
      >
        {sender === "bot" ? (
          <ReactMarkdown
            components={{
              // Remove paragraph wrapper to keep inline styling
              p: ({ children }) => <>{children}</>,
              // Style bold text
              strong: ({ children }) => <strong style={{ fontWeight: 600 }}>{children}</strong>,
              // Style links
              a: ({ href, children }) => (
                <a href={href} style={{ color: 'var(--primary-color)', textDecoration: 'underline' }}>
                  {children}
                </a>
              ),
            }}
          >
            {hasAlt && showOriginal ? originalText : text}
          </ReactMarkdown>
        ) : (
          hasAlt && showOriginal ? originalText : text
        )}
        {hasAlt && (
          <button
            type="button"
            onClick={() => setShowOriginal((v) => !v)}
            className="btn btn-link"
            style={{ marginTop: 6, fontSize: 12 }}
          >
            {showOriginal ? "View translated" : "View original"}
          </button>
        )}
      </div>
    </div>
  );
}