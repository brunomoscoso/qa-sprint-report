param([Parameter(Mandatory=$true)][string]$Directory)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Read-XmlEntry($archive, [string]$name) {
  $entry = $archive.GetEntry($name)
  if ($null -eq $entry) { return $null }
  $reader = [System.IO.StreamReader]::new($entry.Open())
  try {
    $document = [System.Xml.XmlDocument]::new()
    $document.XmlResolver = $null
    $document.LoadXml($reader.ReadToEnd())
    return ,$document
  } finally { $reader.Dispose() }
}
$result = @(Get-ChildItem -LiteralPath $Directory -Recurse -File -Filter *.xlsx | ForEach-Object {
  $file = $_
  $archive = $null
  try {
    # O leitor .NET também deve conseguir abrir exportações antigas com caminhos longos.
    $archivePath = $file.FullName
    if (-not $archivePath.StartsWith('\\?\')) {
      if ($archivePath.StartsWith('\\')) { $archivePath = '\\?\UNC\' + $archivePath.Substring(2) }
      else { $archivePath = '\\?\' + $archivePath }
    }
    $archive = [System.IO.Compression.ZipFile]::OpenRead($archivePath)
    $shared = Read-XmlEntry $archive 'xl/sharedStrings.xml'
    $strings = @()
    if ($null -ne $shared) {
      $strings = @($shared.SelectNodes('//*[local-name()="si"]') | ForEach-Object {
        ($_.SelectNodes('.//*[local-name()="t"]') | ForEach-Object { $_.InnerText }) -join ''
      })
    }
    $book = Read-XmlEntry $archive 'xl/workbook.xml'
    $relations = Read-XmlEntry $archive 'xl/_rels/workbook.xml.rels'
    $sheets = @($book.SelectNodes('//*[local-name()="sheet"]') | ForEach-Object {
      $name = $_.GetAttribute('name')
      $relationId = $_.GetAttribute('id', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships')
      $relation = $relations.SelectNodes('//*[local-name()="Relationship"]') | Where-Object { $_.GetAttribute('Id') -eq $relationId }
      $target = $relation.GetAttribute('Target')
      if ($target.StartsWith('/')) { $target = $target.TrimStart('/') } else { $target = 'xl/' + $target }
      $sheet = Read-XmlEntry $archive $target
      if ($null -eq $sheet) { throw "Folha ausente: $name" }
      $rows = @($sheet.SelectNodes('//*[local-name()="sheetData"]/*[local-name()="row"]') | ForEach-Object {
        $values = [System.Collections.Generic.List[string]]::new()
        foreach ($cell in $_.SelectNodes('./*[local-name()="c"]')) {
          $letters = $cell.GetAttribute('r') -replace '[0-9]', ''
          $column = 0
          foreach ($letter in $letters.ToCharArray()) { $column = $column * 26 + [int]$letter - 64 }
          while ($values.Count -lt $column) { $values.Add('') }
          $value = $cell.SelectSingleNode('./*[local-name()="v"]')
          $text = ''
          if ($cell.GetAttribute('t') -eq 's' -and $null -ne $value) { $text = $strings[[int]$value.InnerText] }
          elseif ($cell.GetAttribute('t') -eq 'inlineStr') { $text = ($cell.SelectNodes('.//*[local-name()="t"]') | ForEach-Object { $_.InnerText }) -join '' }
          elseif ($null -ne $value) { $text = $value.InnerText }
          if ($column -gt 0) { $values[$column - 1] = $text }
        }
        ,($values.ToArray())
      })
      @{ name = $name; rows = $rows }
    })
    @{ file = $file.FullName; sheets = $sheets }
  } catch {
    @{ file = $file.FullName; sheets = @(); error = $_.Exception.Message }
  } finally { if ($null -ne $archive) { $archive.Dispose() } }
})
ConvertTo-Json -InputObject $result -Depth 10 -Compress
