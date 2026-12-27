import { useId, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Search,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { Avatar } from "@/components/RecordTools";
import "./picker.css";

type Person = { id: string; label: string };
type Props = {
  workers: Person[];
  value: string;
  select: (id: string) => void;
  filter?: boolean;
  invalid?: boolean;
  disabled?: boolean;
};

export function WorkerPicker({
  workers,
  value,
  select,
  filter,
  invalid,
  disabled,
}: Props) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [opened, setOpened] = useState(false);
  const [query, search] = useState("");
  const [active, highlight] = useState(0);
  const chosen = workers.find((w) => w.id === value);
  const title = filter ? "Filter pekerja" : "Pilih pekerja";
  const term = query.trim().toLowerCase();
  const matches = opened
    ? workers.filter((w) => w.label.toLowerCase().includes(term))
    : [];
  if (filter && !term) matches.unshift({ id: "", label: "Semua pekerja" });
  const choose = (person: Person) => {
    select(person.id);
    dialog.current?.close();
  };
  function move(index: number) {
    highlight(index);
    list.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }
  return (
    <div className={"shift-picker" + (filter ? " shift-filter" : "")}>
      {!filter && <span>Pekerja</span>}
      <button
        type="button"
        className="ui-input shift-trigger"
        aria-haspopup="dialog"
        aria-label={
          title +
          ", " +
          (chosen?.label || (filter ? "Semua pekerja" : "Belum dipilih"))
        }
        aria-expanded={opened}
        aria-describedby={invalid ? id + "-error" : undefined}
        disabled={disabled}
        onClick={() => {
          search("");
          highlight(0);
          setOpened(true);
          dialog.current?.showModal();
          input.current?.focus();
        }}
      >
        {filter ? <UsersRound size={17} /> : <UserRound size={17} />}
        <span>
          {chosen?.label || (filter ? "Semua pekerja" : "Cari nama atau ID")}
        </span>
        <ChevronDown size={16} />
      </button>
      {invalid && (
        <span id={id + "-error"} role="alert" className="text-red-700">
          Pilih pekerja untuk jadwal ini.
        </span>
      )}
      <dialog
        ref={dialog}
        className="shift-options"
        aria-label={title}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        onClose={() => setOpened(false)}
      >
        <div>
          <header>
            <h3>{title}</h3>
            <button
              type="button"
              aria-label="Tutup pilihan"
              onClick={() => dialog.current?.close()}
            >
              <X size={19} />
            </button>
          </header>
          <label className="shift-search">
            <Search size={18} />
            <input
              type="search"
              ref={input}
              role="combobox"
              aria-label="Cari nama atau ID"
              aria-autocomplete="list"
              aria-expanded={opened}
              aria-controls={id}
              aria-activedescendant={
                matches[active] ? id + "-" + active : undefined
              }
              placeholder="Cari nama atau ID"
              autoComplete="off"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                highlight(0);
                if (list.current) list.current.scrollTop = 0;
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (matches[active]) choose(matches[active]);
                } else if (
                  matches.length &&
                  (e.key === "ArrowDown" || e.key === "ArrowUp")
                ) {
                  e.preventDefault();
                  move(
                    (active +
                      (e.key === "ArrowDown" ? 1 : -1) +
                      matches.length) %
                      matches.length,
                  );
                }
              }}
            />
          </label>
          <ul ref={list} role="listbox" id={id} aria-label="Daftar pekerja">
            {matches.map((w, i) => {
              const [name, code] = w.label.split(" · ");
              return (
                <li
                  key={w.id}
                  role="option"
                  id={id + "-" + i}
                  aria-selected={w.id === value}
                  data-active={active === i}
                  onMouseMove={() => highlight(i)}
                  onClick={() => choose(w)}
                >
                  {w.id ? <Avatar name={name} /> : <UsersRound size={20} />}
                  <span>
                    {name}
                    {code && <small>ID {code}</small>}
                  </span>
                  {w.id === value && <Check size={18} />}
                </li>
              );
            })}
          </ul>
          {!matches.length && opened && (
            <p role="status">
              Pekerja tidak ditemukan. Coba nama atau ID lain.
            </p>
          )}
        </div>
      </dialog>
    </div>
  );
}
