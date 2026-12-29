import { PRODUCT_SHORT } from "../../shared/product";
import familyFit from "./family-fit.svg";
import lockup from "./tacedge-lockup-cream.svg";

/** The approved TAC-EDGE lockup, as drawn, with this app's wordmark beside or beneath it. */
export function Brand({ large = false }: { large?: boolean }) {
  return (
    <span className="brand" data-large={large || undefined}>
      <img src={lockup} alt="TAC-EDGE" width={1978} height={391} />
      <img className="wordmark" src={familyFit} alt={PRODUCT_SHORT} width={4611} height={1060} />
    </span>
  );
}
