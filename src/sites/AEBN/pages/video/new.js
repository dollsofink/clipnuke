var text = ``

var data = {}

$(`[name="title"]`).eq(0).val(title)
$(`[name="description"]`).eq(0).val(description)
$(`[name="additional"]`).eq(0).val(additionalInfo)
$(`[name="seriesName"]`).eq(0).val(series)

// Studios
if (studios.length > 1) {
    $("#addStudio").prop("disabled", false);
    $("#addStudio").click()
}
var i = 0;
for await (var studio of studios) {
    $(`[name="studioName"]`).eq(0).val(studio)
    i++;
}

// Pornstars
if (pornstars.length > 1) {
    $("#addStar").prop("disabled", false);
    $("#addStar").click()
}
var i = 0;
for await (var pornstar of pornstars) {
    $(`[name="starName"]`).eq(0).val(pornstar)
    i++;
}

// Directors
if (directors.length > 1) {
    $("#addDirector").prop("disabled", false);
    $("#addDirector").click()
}
var i = 0;
for await (var director of directors) {
    $(`[name="directorName"]`).eq(0).val(director)
    i++;
}

// Release Date
$(`[name="releaseDate"]`).eq(0).val(releaseDate)
// Publication Date
$(`[name="publicationDate"]`).eq(0).val(publicationDate)

// Check box to verify form
$(`[name="verify-content"]`).eq(0).prop('checked', true)