// Prévisualisation et contrôle côté navigateur avant l'envoi des photos.
// Le serveur revérifie tout (type réel, taille, nombre) : ceci n'est qu'un confort.
(function () {
  var panel = document.getElementById('photo-uploader');
  var input = document.getElementById('photo-input');
  if (!panel || !input) {
    return;
  }

  var remaining = parseInt(panel.getAttribute('data-remaining'), 10);
  var maxSize = parseInt(panel.getAttribute('data-max-size'), 10);
  var allowed = ['image/jpeg', 'image/png', 'image/webp'];
  var errorBox = document.getElementById('photo-error');
  var preview = document.getElementById('photo-preview');
  var submit = document.getElementById('photo-submit');

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = !message;
    submit.disabled = !!message;
  }

  input.addEventListener('change', function () {
    preview.innerHTML = '';
    showError('');
    var files = Array.prototype.slice.call(input.files);

    if (files.length > remaining) {
      showError('Trop de photos : vous pouvez encore en ajouter ' + remaining + '.');
      return;
    }
    for (var i = 0; i < files.length; i++) {
      if (allowed.indexOf(files[i].type) === -1) {
        showError('Format refusé : seuls les fichiers JPEG, PNG et WebP sont acceptés.');
        return;
      }
      if (files[i].size > maxSize) {
        showError('Photo trop lourde : 5 Mo maximum par fichier.');
        return;
      }
    }

    files.forEach(function (file) {
      var figure = document.createElement('figure');
      figure.className = 'photo-preview-item';
      var img = document.createElement('img');
      img.alt = file.name;
      img.src = URL.createObjectURL(file);
      img.onload = function () { URL.revokeObjectURL(img.src); };
      figure.appendChild(img);
      preview.appendChild(figure);
    });
  });
})();
