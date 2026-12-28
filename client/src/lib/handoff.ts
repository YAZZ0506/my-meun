// 在「+」里选好的照片，带到「记一顿」页面去
let waiting: File[] = []
export function handOver(files: File[]) {
  waiting = files
}
export function takeOver(): File[] {
  const files = waiting
  waiting = []
  return files
}
