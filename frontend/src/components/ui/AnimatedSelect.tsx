import { AppIcon } from "./AppIcon.js";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import { ChevronDownIcon } from "./ChevronDownIcon.js";
import { useAnimatedPresence } from "./useAnimatedPresence.js";

type SelectOption = { value: string; label: string };
type AnimatedSelectProps = { label: string; value: string; options: readonly SelectOption[]; onChange: (value: string) => void };

export default function AnimatedSelect({ label, value, options, onChange }: AnimatedSelectProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const presence = useAnimatedPresence<HTMLDivElement>(open, "popover", triggerRef);
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  const choose = (index: number) => {
    const option = options[index];
    if (option) onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  };
  const toggle = () => { setActiveIndex(selectedIndex); setOpen((current) => !current); };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(open ? (activeIndex + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length : selectedIndex);
      setOpen(true);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault(); setActiveIndex(event.key === "Home" ? 0 : options.length - 1); setOpen(true);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault(); if (open) choose(activeIndex); else toggle();
    } else if (event.key === "Escape") {
      event.preventDefault(); setOpen(false); triggerRef.current?.focus();
    } else if (event.key === "Tab") setOpen(false);
  };

  return (
    <div ref={rootRef} className="animated-select" onKeyDown={onKeyDown}>
      <button ref={triggerRef} className="select-trigger" type="button" role="combobox" aria-label={label} aria-expanded={open} aria-haspopup="listbox" aria-controls={id} aria-activedescendant={open ? `${id}-${activeIndex}` : undefined} onClick={toggle}>
        <span>{options[selectedIndex]?.label}</span><ChevronDownIcon />
      </button>
      {presence.present && <div ref={presence.panelRef} className="select-popover" role="listbox" id={id} aria-label={label} aria-hidden={!open} data-closing={presence.closing || undefined}>
        {options.map((option, index) => <button type="button" role="option" id={`${id}-${index}`} aria-selected={value === option.value} tabIndex={-1} className={index === activeIndex ? "is-highlighted" : ""} onMouseDown={(event) => event.preventDefault()} onMouseMove={() => setActiveIndex(index)} onClick={() => choose(index)} key={option.value}>{option.label}<span aria-hidden="true">{value === option.value ? <AppIcon name="check" size={16} /> : null}</span></button>)}
      </div>}
    </div>
  );
}
