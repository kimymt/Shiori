let search = "";

/** 詳細から戻ったときに、一覧の検索と絞り込みの条件を保つ */
export const listPath = () => `/${search}`;
export const rememberList = (value: string) => void (search = value);
