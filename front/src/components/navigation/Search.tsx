import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { catalog, normalize } from "../../services";

import { launchUrl } from "../../config/brand";
import { money } from "../../utils";
export function SearchPanel() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(-1);
  const navigate = useNavigate();
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(text.trim());
      setIndex(-1);
    }, 200);
    return () => clearTimeout(timer);
  }, [text]);
  const matches = useMemo(() => {
    const products = query
      ? catalog.list(undefined, query).data.slice(0, 5)
      : [];
    const normalized = normalize(query);
    const categories = catalog.categories.filter((c) =>
      normalize(c.name).includes(normalized),
    );
    return [
      ...products.map((p) => ({
        url: p.range ? launchUrl(p.slug) : "/product/" + p.slug,
        name: p.name,
        image: p.image,
        detail: money(p.price),
      })),
      ...categories.map((c) => ({
        url: "/collections/" + c.slug,
        name: c.name,
        image: c.image,
        detail: "Collection",
      })),
    ];
  }, [query]);
  const full = "/search?q=" + encodeURIComponent(text.trim());
  return (
    <form
      className="search-panel"
      onSubmit={(e) => {
        e.preventDefault();
        navigate(matches[index]?.url ?? full);
      }}
    >
      <div className="flex border-b">
        <input
          data-search
          className="flex-1 min-w-0 py-3"
          type="text"
          placeholder="Rechercher un produit…"
          aria-label="Rechercher"
          role="combobox"
          aria-expanded={matches.length > 0}
          aria-controls="suggestions"
          aria-autocomplete="list"
          aria-activedescendant={index >= 0 ? "match" + index : undefined}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setIndex(-1);
          }}
          onKeyDown={(e) => {
            if (
              text.trim() !== query ||
              !matches.length ||
              !["ArrowUp", "ArrowDown"].includes(e.key)
            )
              return;
            e.preventDefault();
            const next =
              e.key === "ArrowDown"
                ? (index + 1) % matches.length
                : index <= 0
                  ? matches.length - 1
                  : index - 1;
            setIndex(next);
            document
              .getElementById("match" + next)
              ?.scrollIntoView({ block: "nearest" });
          }}
        />
        <button aria-label="Lancer la recherche">
          <ArrowRight />
        </button>
      </div>
      <p className="text-sm my-5" role="status">
        {!query
          ? "Explorer les collections"
          : matches.length
            ? matches.length +
              (matches.length === 1 ? " suggestion" : " suggestions")
            : "Aucun résultat. Essayez « pneu » ou « intérieur »."}
      </p>
      <div role="listbox" aria-label="Suggestions" id="suggestions">
        {matches.map((item, i) => (
          <Link
            id={"match" + i}
            key={item.url}
            to={item.url}
            role="option"
            aria-selected={index === i}
            className="flex items-center gap-3 py-2 text-sm"
          >
            <img
              width="48"
              height="48"
              className="size-12 object-cover"
              alt=""
              src={item.image}
            />
            <span className="flex-1">{item.name}</span>
            <small>{item.detail}</small>
          </Link>
        ))}
      </div>
      <Link className="button mt-6 w-full" to={text.trim() ? full : "/shop"}>
        {text.trim() ? "Voir tous les résultats" : "Voir la boutique"}
      </Link>
    </form>
  );
}
