export const editorialConfig = Object.freeze({
  mode: 'production',
  apiBaseUrl: '',
  origin: 'https://lions-pride-editorial-api.editor-936.workers.dev',
  // Kakao JavaScript key is public by design; it only works on domains registered in Kakao Developers.
  kakaoJsKey: 'c59ea7a204900d88c99ba6b04c374996'
});

export function editorialUrl(path) {
  return `${location.hostname === 'jdlions.github.io' ? editorialConfig.origin : ''}${path}`;
}

