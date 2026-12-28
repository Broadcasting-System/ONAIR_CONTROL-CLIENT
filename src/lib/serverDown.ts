/** 서버에 닿지 않아 못 불러왔을 때 — '없어요'·'권한이 없어요' 대신 이 문구를 보인다 */
export const SERVER_DOWN = "서버에 연결하지 못했어요";

/** react-query refetchInterval — 못 불러왔으면 5초마다 다시 (서버가 돌아오면 새로고침 없이 돌아오게) */
export const retryWhileDown =
  (normal: number | false = false) =>
  (q: { state: { status: string } }): number | false =>
    q.state.status === "error" ? 5000 : normal;
