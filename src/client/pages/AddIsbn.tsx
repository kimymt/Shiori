import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router";
import { toIsbn13 } from "../../shared/isbn";
import { Page } from "../components/ui";

/** P-05 本を追加: ISBN入力 */
export function AddIsbn() {
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    const isbn13 = toIsbn13(value);
    if (isbn13) void navigate(`/add/confirm?isbn=${isbn13}`);
    else setInvalid(true);
  }

  return (
    <Page title="ISBNを入力" back="/add/scan">
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="isbn">ISBN</label>
          <input
            id="isbn"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            value={value}
            aria-invalid={invalid}
            aria-describedby="isbn-hint"
            onChange={(e) => {
              setValue(e.target.value);
              setInvalid(false);
            }}
          />
          <small id="isbn-hint">10桁または13桁。ハイフンは省けます。末尾が「X」の場合は、キーボードを切り替えて入力してください。</small>
          {invalid && <p role="alert">ISBNが正しくありません。数字を確認してください。</p>}
        </div>
        <button className="primary" type="submit">次へ</button>
      </form>
    </Page>
  );
}
