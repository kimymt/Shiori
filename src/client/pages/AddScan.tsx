import { Link, useNavigate } from "react-router";
import { Page } from "../components/ui";
import { Scanner } from "../scanner/Scanner";

/** P-04 本を追加: 読取 */
export function AddScan() {
  const navigate = useNavigate();
  return (
    <Page title="本を追加" back="/">
      <Scanner onRead={(isbn13) => void navigate(`/add/confirm?isbn=${isbn13}`)} />
      <div className="actions">
        <Link className="button" to="/add/isbn">ISBNを入力</Link>
        <Link className="button" to="/add/manual">ISBNなしで登録</Link>
      </div>
    </Page>
  );
}
