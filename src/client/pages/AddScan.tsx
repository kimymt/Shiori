import { Link, useLocation, useNavigate } from "react-router";
import { Page } from "../components/ui";
import { listPath } from "../listPath";
import { Scanner } from "../scanner/Scanner";

/** 連続モードで、直前に登録した本 */
export interface Added {
  title: string;
  isbn13: string;
}

/** P-04 本を追加: 読取 */
export function AddScan() {
  const navigate = useNavigate();
  const added = useLocation().state as Added | null;
  return (
    <Page title="本を追加" back={listPath()}>
      {added && <p className="notice" role="status">「{added.title}」を登録しました。次の本を読み取れます。</p>}
      <Scanner ignore={added?.isbn13} onRead={(isbn13) => void navigate(`/add/confirm?isbn=${isbn13}`)} />
      <div className="actions">
        <Link className="button" to="/add/isbn">ISBNを入力</Link>
        <Link className="button" to="/add/manual">ISBNなしで登録</Link>
      </div>
    </Page>
  );
}
