import "@testing-library/jest-dom";
import { configure } from "@testing-library/react";

// findBy*/waitFor menunggu maks. 1 detik secara bawaan; terlalu ketat saat suite jalan paralel.
configure({ asyncUtilTimeout: 5000 });

// jsdom belum mengimplementasikan showModal/close pada <dialog>.
if (typeof HTMLDialogElement !== "undefined" && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}
