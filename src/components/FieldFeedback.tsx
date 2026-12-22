"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle } from "lucide-react";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function message(field:Field) {
  const state = field.validity;
  if (state.customError) return field.validationMessage;
  if (state.badInput) return "Masukkan angka yang valid.";
  if (state.valueMissing) return field instanceof HTMLSelectElement ? "Pilih salah satu opsi." : "Isi kolom ini untuk melanjutkan.";
  if (state.typeMismatch && field.type==="url") return "Masukkan alamat lengkap yang diawali https://";
  if (state.patternMismatch && field.id==="new-account-username") return "Gunakan 6–16 huruf kecil atau angka, diawali huruf.";
  if (field instanceof HTMLInputElement) {
    if (state.rangeUnderflow) return "Nilai minimum adalah "+field.min+".";
    if (state.rangeOverflow) return "Nilai maksimum adalah "+field.max+".";
    if (state.stepMismatch) return "Gunakan kelipatan "+(field.step || "1")+".";
  }
  return "Periksa kembali format isian ini.";
}

export function FieldFeedback() {
  const [field,setField] = useState<Field|null>(null);
  useEffect(()=>{
    let selecting = false;
    function invalid(event:Event) {
      const target = event.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) return;
      event.preventDefault();
      if (selecting) return;
      selecting = true;
      setField(target);
      target.focus({preventScroll:true});
      target.scrollIntoView({block:"center",inline:"nearest"});
      setTimeout(()=>{selecting=false;},0);
    }
    document.addEventListener("invalid",invalid,true);
    return ()=>document.removeEventListener("invalid",invalid,true);
  },[]);
  useEffect(()=>{
    if (!field) return;
    const clear = ()=>setField(null);
    field.setAttribute("aria-invalid","true");
    field.setAttribute("aria-errormessage","field-problem");
    field.addEventListener("input",clear);
    field.addEventListener("blur",clear);
    return ()=>{
      field.removeEventListener("input",clear);
      field.removeEventListener("blur",clear);
      field.removeAttribute("aria-invalid");
      field.removeAttribute("aria-errormessage");
    };
  },[field]);
  const container = field?.closest(".orbit-field")?.parentElement ?? field?.parentElement;
  if (!field || !container) return null;
  return createPortal(<span id="field-problem" role="alert" className="ui-arrive mt-2 flex basis-full items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-800">
    <AlertCircle size={16} className="shrink-0" aria-hidden/>{message(field)}
  </span>,container);
}
