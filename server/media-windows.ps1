# Ajudante do modo Spotify no Windows (server/media.js): le e controla o app do Spotify pelos controles de midia do
# sistema (SMTC, Windows 10 1809+). Fica aberto lendo "<id> <comando>" da entrada e responde uma linha JSON por pedido.
# Sem acentos de proposito: o PowerShell 5.1 le arquivos sem BOM como ANSI.
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch { } # sem isso so os acentos sofrem

Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
[void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
[void][Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
[void][Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime]

# O PowerShell 5.1 nao tem "await": a operacao do WinRT vira uma Task.
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Await($operation, [Type]$type) {
    $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
    if (-not $task.Wait(3000)) { throw 'timeout' }
    $task.Result
}
$asStream = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [Type[]]@([Windows.Storage.Streams.IInputStream]))

$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
$manager = $null

# So a sessao do Spotify (instalador ou Microsoft Store): navegador e o proprio radio do MFD ficam de fora.
function Get-Spotify {
    if (-not $script:manager) { $script:manager = Await ($managerType::RequestAsync()) $managerType }
    $script:manager.GetSessions() | Where-Object { $_.SourceAppUserModelId -match 'spotify' } | Select-Object -First 1
}

function Get-Media($session) {
    Await ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
}

while ($null -ne ($line = [Console]::In.ReadLine())) {
    $id, $command = $line.Split(' ')
    $reply = @{ id = [int]$id; ok = $false }
    try {
        $session = Get-Spotify
        $reply.running = [bool]$session
        if ($session) {
            switch ($command) {
                'state' {
                    $media = Get-Media $session
                    $reply.playing = "$($session.GetPlaybackInfo().PlaybackStatus)" -eq 'Playing'
                    $reply.title = "$($media.Title)"
                    $reply.artist = "$($media.Artist)"
                    $reply.hasArt = [bool]$media.Thumbnail
                }
                'art' {
                    $media = Get-Media $session
                    if ($media.Thumbnail) {
                        $source = Await ($media.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
                        $memory = New-Object System.IO.MemoryStream
                        $asStream.Invoke($null, @($source)).CopyTo($memory)
                        $reply.art = [Convert]::ToBase64String($memory.ToArray())
                    }
                }
                'toggle' { [void](Await ($session.TryTogglePlayPauseAsync()) ([bool])) }
                'pause' { [void](Await ($session.TryPauseAsync()) ([bool])) }
                'next' { [void](Await ($session.TrySkipNextAsync()) ([bool])) }
                'prev' { [void](Await ($session.TrySkipPreviousAsync()) ([bool])) }
            }
        }
        $reply.ok = $true
    } catch {
        $script:manager = $null
        $reply.error = "$_"
    }
    [Console]::Out.WriteLine((ConvertTo-Json $reply -Compress))
}
