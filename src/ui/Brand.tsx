import lockup from "./tacedge-lockup-cream.svg";

/** The approved TAC-EDGE lockup, as drawn, with this app's name beside or beneath it. */
export function Brand({ large = false }: { large?: boolean }) {
  return (
    <span className="brand" data-large={large || undefined}>
      <img src={lockup} alt="TAC-EDGE" width={1978} height={391} />
      <span>Workout</span>
    </span>
  );
}
