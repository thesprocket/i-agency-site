"use client";

import { useState } from "react";
import { fmtDate, fmtDateTime, fmtPct, type ProjectView } from "@/lib/portal";

type Act = (body: Record<string, unknown>) => Promise<void>;

/**
 * Таск-лист проекта: этапы из «Процесса» с задачами, требования клиента из брифа и комментарии.
 * С act — режим админа (можно отмечать и добавлять), без act — только просмотр (кабинет клиента).
 */
export default function ProjectBoard({ project, act }: { project: ProjectView; act?: Act }) {
  const edit = Boolean(act) && project.status === "active";
  const current = project.stages.find((s) => s.idx === project.currentStage);
  const reqDone = project.requirements.filter((r) => r.done).length;

  return (
    <div className="portal-split">
      <div className="stack">
        <section className="card">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Прогресс</p>
              <p className="portal-h2 mt-3">{fmtPct(project.progress)}</p>
            </div>
            {current && project.status === "active" && (
              <p className="text-right text-[14px]">
                <span className="muted">Сейчас: </span>
                {current.title}
              </p>
            )}
          </div>
          <div className="progress mt-4" aria-hidden>
            <span style={{ transform: `scaleX(${project.progress})` }} />
          </div>
        </section>

        <section className="card">
          <p className="eyebrow">Этапы работы</p>
          <ol className="mt-3">
            {project.stages.map((s) => (
              <Stage key={s.id} stage={s} current={s.idx === project.currentStage && project.status === "active"} act={edit ? act : undefined} />
            ))}
          </ol>
        </section>
      </div>

      <div className="stack">
        <section className="card">
          <div className="flex items-center justify-between gap-3">
            <p className="eyebrow">Требования из брифа</p>
            <span className="badge">
              {reqDone} / {project.requirements.length}
            </span>
          </div>
          <ul className="mt-3">
            {project.requirements.map((r) => (
              <li key={r.id} className={`check ${r.done ? "is-done" : ""}`}>
                <CheckBox on={r.done} label={r.text} onToggle={edit ? () => act!({ action: "toggleRequirement", itemId: r.id }) : undefined} />
                <span className="check-text">
                  {r.text}
                  {!r.fromBrief && <span className="muted"> · добавлено студией</span>}
                </span>
                {edit && (
                  <button type="button" className="check-del" aria-label="Удалить требование" onClick={() => confirm("Удалить требование?") && act!({ action: "deleteRequirement", itemId: r.id })}>
                    ✕
                  </button>
                )}
              </li>
            ))}
            {project.requirements.length === 0 && <li className="muted py-2 text-[14px]">Требований пока нет.</li>}
          </ul>
          {edit && <AddLine placeholder="Новое требование" onAdd={(text) => act!({ action: "addRequirement", text })} />}
        </section>

        <Comments project={project} act={act} />
      </div>
    </div>
  );
}

function CheckBox({ on, label, onToggle }: { on: boolean; label: string; onToggle?: () => void }) {
  if (!onToggle)
    return (
      <span className={`check-box ${on ? "is-on" : ""}`} role="img" aria-label={on ? "Выполнено" : "Не выполнено"}>
        {on ? "✓" : ""}
      </span>
    );
  return (
    <button type="button" className={`check-box ${on ? "is-on" : ""}`} role="checkbox" aria-checked={on} aria-label={label} onClick={onToggle}>
      {on ? "✓" : ""}
    </button>
  );
}

function Stage({ stage, current, act }: { stage: ProjectView["stages"][number]; current: boolean; act?: Act }) {
  return (
    <li className={`pstage ${stage.done ? "is-done" : ""} ${current ? "is-current" : ""}`}>
      <span className="pstage-dot">{stage.done ? "✓" : String(stage.idx + 1).padStart(2, "0")}</span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h3 className="pstage-title font-display text-[19px] font-medium tracking-[-0.02em]">{stage.title}</h3>
          {stage.time && !stage.done && <span className="badge">{stage.time}</span>}
          {current && <span className="badge is-strong">Текущий этап</span>}
          {stage.done && stage.doneAt && <span className="badge">Готово {fmtDate(stage.doneAt)}</span>}
        </div>
        <p className="muted mt-1 text-[14px] leading-relaxed">{stage.text}</p>

        {stage.tasks.length > 0 && (
          <ul className="mt-2">
            {stage.tasks.map((t) => (
              <li key={t.id} className={`check ${t.done ? "is-done" : ""}`}>
                <CheckBox on={t.done} label={t.title} onToggle={act ? () => act({ action: "toggleTask", itemId: t.id }) : undefined} />
                <span className="check-text">{t.title}</span>
                {act && (
                  <button type="button" className="check-del" aria-label="Удалить задачу" onClick={() => act({ action: "deleteTask", itemId: t.id })}>
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {act && (
          <>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={`btn-sm ${stage.done ? "is-on" : ""}`} onClick={() => act({ action: "toggleStage", stageId: stage.id })}>
                {stage.done ? "✓ Этап закрыт" : "Закрыть этап"}
              </button>
              {!current && !stage.done && (
                <button type="button" className="btn-sm" onClick={() => act({ action: "setStage", stageId: stage.id })}>
                  Сделать текущим
                </button>
              )}
            </div>
            <AddLine placeholder="Новая задача этапа" onAdd={(title) => act({ action: "addTask", stageId: stage.id, title })} />
          </>
        )}
      </div>
    </li>
  );
}

function AddLine({ placeholder, onAdd }: { placeholder: string; onAdd: (v: string) => Promise<void> }) {
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mt-3 flex gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!v.trim()) return;
        setBusy(true);
        try {
          await onAdd(v.trim());
          setV("");
        } finally {
          setBusy(false);
        }
      }}
    >
      <input className="input !py-2 !text-[14px]" placeholder={placeholder} value={v} maxLength={400} onChange={(e) => setV(e.target.value)} />
      <button type="submit" className="btn-sm" disabled={busy || !v.trim()}>
        Добавить
      </button>
    </form>
  );
}

function Comments({ project, act }: { project: ProjectView; act?: Act }) {
  const [text, setText] = useState("");
  const [stageId, setStageId] = useState<string>("");
  const [internal, setInternal] = useState(false);
  const [busy, setBusy] = useState(false);
  const stageTitle = (id: number | null) => project.stages.find((s) => s.id === id)?.title;
  if (!act && project.comments.length === 0) return null;

  return (
    <section className="card">
      <p className="eyebrow">Комментарии</p>
      {act && (
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!text.trim()) return;
            setBusy(true);
            try {
              await act({ action: "addComment", text: text.trim(), stageId: stageId ? Number(stageId) : null, internal });
              setText("");
            } finally {
              setBusy(false);
            }
          }}
        >
          <textarea className="input !text-[14px]" rows={3} maxLength={2000} placeholder="Комментарий для клиента или для команды" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="flex flex-wrap items-center gap-2">
            <select className="input !w-auto !py-2 !text-[13px]" value={stageId} onChange={(e) => setStageId(e.target.value)} aria-label="Этап">
              <option value="">Ко всему проекту</option>
              {project.stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
            <button type="button" className={`btn-sm ${internal ? "is-on" : ""}`} aria-pressed={internal} onClick={() => setInternal((v) => !v)}>
              {internal ? "Только для команды" : "Видно клиенту"}
            </button>
            <button type="submit" className="btn-sm ml-auto" disabled={busy || !text.trim()}>
              Отправить
            </button>
          </div>
        </form>
      )}
      <ul className="mt-4">
        {project.comments.map((c) => (
          <li key={c.id} className="comment">
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span className="font-semibold">{c.author}</span>
              <span className="muted">{fmtDateTime(c.createdAt)}</span>
              {c.stageId != null && <span className="badge">{stageTitle(c.stageId)}</span>}
              {c.internal && <span className="badge is-strong">Для команды</span>}
              {act && (
                <button type="button" className="check-del" aria-label="Удалить комментарий" onClick={() => confirm("Удалить комментарий?") && act({ action: "deleteComment", itemId: c.id })}>
                  ✕
                </button>
              )}
            </div>
            <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed">{c.text}</p>
          </li>
        ))}
        {project.comments.length === 0 && <li className="muted text-[14px]">Комментариев пока нет.</li>}
      </ul>
    </section>
  );
}
