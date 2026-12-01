import { Link } from "react-router-dom";
import { ArrowLeft, Compass } from "lucide-react";
import { Brand } from "../components/Brand";
import { useDocumentTitle } from "../lib/hooks";

export function NotFoundPage() {
  useDocumentTitle("Page not found");
  return (
    <div className="not-found">
      <div className="not-found__panel">
        <Brand />
        <span className="not-found__code mono">404</span>
        <h1>That page is not on the map</h1>
        <p>
          The address may be wrong, or the project, task or workspace may no longer exist.
          If a colleague shared a link, ask them to check it.
        </p>
        <div className="not-found__actions">
          <Link to="/workspaces" className="btn btn--primary">
            <Compass size={15} />
            <span>Workspaces</span>
          </Link>
          <button type="button" className="btn btn--secondary" onClick={() => window.history.back()}>
            <ArrowLeft size={15} />
            <span>Go back</span>
          </button>
        </div>
      </div>
    </div>
  );
}
