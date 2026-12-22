import { useEffect, useState } from "react";
import type { Customization } from "../../types";
import { readDesign, sides } from "../../services/artwork";
export function Artwork({ custom }: { custom: Customization }) {
  const [design, setDesign] = useState<Awaited<
    ReturnType<typeof readDesign>
  > | null>(null);
  useEffect(() => {
    let active = true;
    readDesign(custom.id)
      .then((result) => {
        if (active) setDesign(result);
      })
      .catch(() => {
        if (active) setDesign(undefined);
      });
    return () => {
      active = false;
    };
  }, [custom.id]);
  return (
    <div className="line-art">
      <p>
        {custom.shape} · {custom.sides.join(" + ")}
      </p>
      {design === undefined ? (
        <p role="alert">Visuel indisponible</p>
      ) : (
        design && (
          <>
            <div className="flex flex-wrap gap-2">
              {sides.map((side) => {
                const face = design.faces[side];
                return (
                  face && (
                    <a
                      key={side}
                      href={face.preview}
                      download={"NAFAS-" + side + ".webp"}
                      title={"Télécharger le " + side}
                    >
                      <img
                        src={face.preview}
                        width="64"
                        height="58"
                        alt={side}
                      />
                    </a>
                  )
                );
              })}
            </div>
            {design.note && <p>{design.note}</p>}
          </>
        )
      )}
    </div>
  );
}
