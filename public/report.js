const topicLinks = [...document.querySelectorAll('.topic-menu a')]

function showSelectedTopic() {
  const requestedLink = topicLinks.find(link => link.hash === location.hash)
  const selectedLink = requestedLink || topicLinks[0]

  for (const link of topicLinks) {
    const heading = document.getElementById(link.hash.slice(1))
    const selected = link === selectedLink
    heading.closest('section').hidden = !selected
    if (selected) {
      link.setAttribute('aria-current', 'location')
    } else {
      link.removeAttribute('aria-current')
    }
  }

  if (requestedLink) {
    const heading = document.getElementById(requestedLink.hash.slice(1))
    heading.focus({ preventScroll: true })
    heading.scrollIntoView({ block: 'start' })
  }
}

window.addEventListener('hashchange', showSelectedTopic)
showSelectedTopic()
