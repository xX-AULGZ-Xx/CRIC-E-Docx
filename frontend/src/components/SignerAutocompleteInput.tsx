"use client";

import { useMemo, useState } from "react";

export interface SignerSuggestion {
  name: string;
  title: string;
  source?: string;
}

interface SignerAutocompleteInputProps {
  value: string;
  onChange: (val: string) => void;
  onSelectSuggestion: (item: SignerSuggestion) => void;
  suggestions: SignerSuggestion[];
  placeholder?: string;
  className?: string;
}

export function SignerAutocompleteInput({
  value,
  onChange,
  onSelectSuggestion,
  suggestions,
  placeholder = "พิมพ์ชื่อ-สกุล เพื่อค้นหา...",
  className = "ledger-input mb-1.5",
}: SignerAutocompleteInputProps) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return suggestions.slice(0, 10);
    return suggestions
      .filter((s) => s.name.toLowerCase().includes(q) || s.title.toLowerCase().includes(q))
      .slice(0, 10);
  }, [suggestions, value]);

  function handleSelect(item: SignerSuggestion) {
    onSelectSuggestion(item);
    setOpen(false);
  }

  return (
    <div className="relative">
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onFocus={() => {
          setOpen(true);
          setHighlightIdx(0);
        }}
        onBlur={() => {
          // Delay slightly so mousedown/click on option runs first
          setTimeout(() => setOpen(false), 120);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setHighlightIdx(0);
        }}
        onKeyDown={(e) => {
          if (!open || filtered.length === 0) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlightIdx((i) => (i + 1) % filtered.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlightIdx((i) => (i - 1 + filtered.length) % filtered.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            const chosen = filtered[highlightIdx];
            if (chosen) handleSelect(chosen);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={className}
      />
      {open && filtered.length > 0 && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 mt-0.5 max-h-56 overflow-y-auto rounded-md border border-[#CBD5E1] bg-white py-1 shadow-lg"
        >
          {filtered.map((item, idx) => (
            <li
              key={`${item.name}-${idx}`}
              role="option"
              aria-selected={idx === highlightIdx}
              onMouseDown={(e) => {
                e.preventDefault();
                handleSelect(item);
              }}
              onMouseEnter={() => setHighlightIdx(idx)}
              className={`cursor-pointer px-3 py-1.5 text-xs ${
                idx === highlightIdx ? "bg-blue-50 text-[#1E3A8A]" : "text-[#0F172A] hover:bg-slate-50"
              }`}
            >
              <div className="font-medium">{item.name}</div>
              {item.title && <div className="truncate text-[11px] text-[#64748B]">{item.title}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
