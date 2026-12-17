"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

export function BackToTop() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const update = () => setVisible(window.scrollY > 320);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return <button type="button" className={visible ? "back-to-top is-visible" : "back-to-top"}
    aria-label="Back to top" title="Back to top" tabIndex={visible ? 0 : -1} aria-hidden={!visible}
    onClick={() => window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    })}>
    <ArrowUp size={23} aria-hidden="true" />
  </button>;
}
