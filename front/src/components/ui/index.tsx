import {
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
export function Container({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={"wrap " + className} {...props} />;
}
export function Button({ className = "", ...props }: ComponentProps<"button">) {
  return <button className={"button " + className} {...props} />;
}
export function Input(props: ComponentProps<"input">) {
  return <input className="field" {...props} />;
}
export function Select(props: ComponentProps<"select">) {
  return <select className="field" {...props} />;
}
export function Skeleton() {
  return (
    <div
      className="aspect-square bg-border motion-safe:animate-pulse"
      aria-label="Chargement"
      role="status"
    />
  );
}
export function Breadcrumb({ title }: { title: string }) {
  return (
    <nav aria-label="Fil d’Ariane" className="trail">
      <Link to="/">Accueil</Link> / {title}
    </nav>
  );
}
export function EmptyState({
  title,
  primary = false,
}: {
  title: string;
  primary?: boolean;
}) {
  return (
    <div className="py-16 text-center">
      {primary ? (
        <h1 className="mb-8">{title}</h1>
      ) : (
        <h2 className="mb-8">{title}</h2>
      )}
      <Link className="button" to="/shop">
        Voir la boutique
      </Link>
    </div>
  );
}
type ModalProps = {
  kind?: string;
  title: string;
  close: () => void;
  children: ReactNode;
};
export function Dialog({
  title,
  close,
  children,
  drawer = false,
  kind,
}: ModalProps & { drawer?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const trigger = document.activeElement;
    el.showModal();
    el.querySelector<HTMLInputElement>("[data-search]")?.focus({
      preventScroll: true,
    });
    return () => {
      el.close();
      if (
        trigger instanceof HTMLElement &&
        trigger.isConnected &&
        trigger !== document.body
      )
        trigger.focus({ preventScroll: true });
      else if (kind === "cart")
        document
          .querySelector<HTMLElement>("[data-bag]")
          ?.focus({ preventScroll: true });
    };
  }, [kind]);
  return (
    <dialog
      ref={ref}
      data-kind={kind}
      aria-label={title}
      className={drawer ? "drawer" : ""}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="min-h-full p-6 md:p-8">
        <div className="flex items-center justify-between mb-8">
          <h2>{title}</h2>
          <button aria-label="Fermer" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Drawer(props: ModalProps) {
  return <Dialog drawer {...props} />;
}
