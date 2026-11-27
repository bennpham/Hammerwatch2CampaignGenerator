/** A file of the scenario folder, scenario-relative. Binary files arrive base64. */
export interface GeneratedFile {
  path: string
  content: string
  encoding?: 'utf-8' | 'base64'
}
